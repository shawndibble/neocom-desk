import { describe, it, expect } from 'vitest';
import { BASIC_AGENT_TYPE_ID, bakeAgents, bakeNpcCorporations } from './npcAgents.mjs';

const character = (key, name, corporationID, agent) => ({
  _key: key,
  name: { en: name, de: `${name} (de)` },
  corporationID,
  locationID: 60000000 + key,
  ...(agent ? { agent } : {}),
});
const basic = (level, divisionID, isLocator = false) => ({
  agentTypeID: BASIC_AGENT_TYPE_ID,
  level,
  divisionID,
  isLocator,
});

const DIVISIONS = [
  { _key: 22, internalName: 'Distribution' },
  { _key: 24, internalName: 'Security' },
  { _key: 18, internalName: 'R&D' },
];

describe('bakeAgents', () => {
  const characters = [
    character(3000002, 'Bela Zuun', 1000003, basic(2, 24, true)),
    character(3000001, 'Antaken Kamola', 1000002, basic(1, 22)),
    character(3000003, 'Cana Rhion', 1000002, basic(4, 24)),
    character(3000004, 'A CEO', 1000002),
    character(3000005, 'A Research Agent', 1000002, { ...basic(3, 18), agentTypeID: 4 }),
    character(3000006, 'A Storyline Agent', 1000002, { ...basic(3, 24), agentTypeID: 7 }),
  ];

  it('keeps only basic agents, as compact rows ordered by corporation then id', () => {
    expect(bakeAgents(characters, DIVISIONS).agents).toEqual([
      [3000001, 'Antaken Kamola', 1, 22, 1000002, 63000001, 0],
      [3000003, 'Cana Rhion', 4, 24, 1000002, 63000003, 0],
      [3000002, 'Bela Zuun', 2, 24, 1000003, 63000002, 1],
    ]);
  });

  it('leaves out an agent whose level is not 1 to 5, which the app has no rule for', () => {
    const odd = [
      character(3000010, 'Level Zero', 1000002, basic(0, 24)),
      character(3000011, 'Level Six', 1000002, basic(6, 24)),
      character(3000012, 'Level Two', 1000002, basic(2, 24)),
    ];
    expect(bakeAgents(odd, DIVISIONS).agents.map((row) => row[0])).toEqual([3000012]);
  });

  it('names the divisions the kept agents use, and no others', () => {
    expect(bakeAgents(characters, DIVISIONS).divisions).toEqual({
      22: 'Distribution',
      24: 'Security',
    });
  });

  it('skips a basic agent missing its name, level or station rather than writing NaN', () => {
    const broken = [
      { ...character(3000010, 'No Station', 1000002, basic(1, 22)), locationID: undefined },
      { ...character(3000011, '', 1000002, basic(1, 22)) },
      character(3000012, 'No Level', 1000002, { agentTypeID: 2, divisionID: 22 }),
    ];
    expect(bakeAgents(broken, DIVISIONS).agents).toEqual([]);
  });
});

describe('bakeNpcCorporations', () => {
  const corporations = [
    {
      _key: 1000035,
      name: { en: 'Caldari Navy' },
      tickerName: 'CN',
      factionID: 500001,
      stationID: 60003760,
      taxRate: 0.11,
    },
    { _key: 1000002, name: { en: 'CBD Corporation' }, tickerName: 'CBDC', factionID: 500001 },
    { _key: 1000130, name: { en: 'Sisters of EVE' }, tickerName: 'SOE', taxRate: 0 },
    { _key: 1000174, name: { en: 'Polaris Bug Hunters' }, tickerName: 'PBH', deleted: true },
  ];
  const factions = [
    { _key: 500002, name: { en: 'Minmatar Republic' }, sizeFactor: 5 },
    {
      _key: 500001,
      name: { en: 'Caldari State' },
      description: { en: 'The Caldari State is ruled by several mega-corporations.' },
      corporationID: 1000035,
      militiaCorporationID: 1000180,
      solarSystemID: 30000145,
      sizeFactor: 5,
      uniqueName: true,
    },
  ];
  const stations = [
    { _key: 60003760, ownerID: 1000035, solarSystemID: 30000142 },
    { _key: 60003761, ownerID: 1000002, solarSystemID: 30000142 },
    { _key: 60003762, ownerID: 1000002, solarSystemID: 30000145 },
    { _key: 60003763, ownerID: 1000130, solarSystemID: 30000145 },
  ];

  it('bakes each corporation with the optional fields only where it has them, by id', () => {
    expect(bakeNpcCorporations(corporations, factions, stations).corporations).toEqual([
      { id: 1000002, name: 'CBD Corporation', ticker: 'CBDC', factionId: 500001 },
      {
        id: 1000035,
        name: 'Caldari Navy',
        ticker: 'CN',
        factionId: 500001,
        hqStationId: 60003760,
        taxRate: 0.11,
      },
      { id: 1000130, name: 'Sisters of EVE', ticker: 'SOE' },
    ]);
  });

  it('bakes each faction by id with its station counts from the corporations it owns', () => {
    expect(bakeNpcCorporations(corporations, factions, stations).factions).toEqual([
      {
        id: 500001,
        name: 'Caldari State',
        description: 'The Caldari State is ruled by several mega-corporations.',
        corporationId: 1000035,
        militiaCorporationId: 1000180,
        solarSystemId: 30000145,
        sizeFactor: 5,
        isUnique: true,
        stationCount: 3,
        stationSystemCount: 2,
      },
      {
        id: 500002,
        name: 'Minmatar Republic',
        description: '',
        sizeFactor: 5,
        isUnique: false,
        stationCount: 0,
        stationSystemCount: 0,
      },
    ]);
  });
});
