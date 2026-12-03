import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterStandingEntry } from '@/engine/market/standings';
import type { NpcStationEntry } from '@/sde/marketTypes';
import { stationsModel } from './modal/npcInfoModel';
import { buildChain } from './buildChain';
import { loadReprocessingTaxMarks } from './reprocessingTaxMarks';

const mocks = vi.hoisted(() => ({
  standings: vi.fn(),
  skills: vi.fn(),
  stations: vi.fn(),
}));
vi.mock('@/features/character/standings', () => ({
  loadCharacterStandingsResult: mocks.standings,
}));
vi.mock('./standingSkills', () => ({ loadStandingSkills: mocks.skills }));
vi.mock('@/sde/loadMarketSde', () => ({ loadNpcStations: mocks.stations }));
vi.mock('./corporationFactions', () => ({
  loadCorporationFactions: async () => new Map([[CALDARI_NAVY, CALDARI]]),
}));

const PILOT = 90000001;
const CALDARI = 500001;
const CALDARI_NAVY = 1000035;
const FULL_TAKE = 60000001;
const HALF_TAKE = 60000002;
const NO_OWNER = 60000003;
const STATIONS: NpcStationEntry[] = [
  { id: FULL_TAKE, name: 'Full', systemId: 1, ownerCorporationId: CALDARI_NAVY },
  {
    id: HALF_TAKE,
    name: 'Half',
    systemId: 2,
    ownerCorporationId: CALDARI_NAVY,
    reprocessingStationsTake: 0.025,
  },
  { id: NO_OWNER, name: 'Nobody', systemId: 3 },
];
const STANDINGS: CharacterStandingEntry[] = [
  { from_id: CALDARI, from_type: 'faction', standing: 2 },
  { from_id: CALDARI_NAVY, from_type: 'npc_corp', standing: 3 },
];
const SOCIAL = { connections: 4, diplomacy: 0, criminalConnections: 0 };

describe('loadReprocessingTaxMarks', () => {
  beforeEach(() => {
    mocks.standings.mockReset().mockResolvedValue({ entries: STANDINGS, available: true });
    mocks.skills.mockReset().mockResolvedValue({ social: SOCIAL, brokerRelationsLevel: 0 });
    mocks.stations.mockReset().mockResolvedValue(STATIONS);
  });

  it('gives each owned station the tax the NPC corporation modal quotes, reading standings once', async () => {
    const marks = await loadReprocessingTaxMarks(PILOT, [FULL_TAKE, HALF_TAKE, NO_OWNER, 1]);
    const chain = buildChain(
      { kind: 'corporation', id: CALDARI_NAVY },
      STANDINGS,
      new Map([[CALDARI_NAVY, CALDARI]]),
      SOCIAL
    );
    const modal = stationsModel({
      kind: 'corporation',
      id: CALDARI_NAVY,
      stations: [STATIONS[0]!],
      chain,
      standings: STANDINGS,
      skills: { social: SOCIAL, brokerRelationsLevel: 0 },
    }).rows.find((row) => row.kind === 'reprocessing')!;

    expect([...marks.keys()]).toEqual([FULL_TAKE, HALF_TAKE]);
    expect(marks.get(FULL_TAKE)).toBe(modal.atYoursPct);
    expect(marks.get(FULL_TAKE)).toBeGreaterThan(0);
    expect(marks.get(HALF_TAKE)).toBeCloseTo(marks.get(FULL_TAKE)! / 2, 10);
    expect(mocks.standings).toHaveBeenCalledTimes(1);
    expect(mocks.skills).toHaveBeenCalledTimes(1);
  });

  it('marks nothing while skills are unknown', async () => {
    mocks.skills.mockResolvedValue(null);
    expect((await loadReprocessingTaxMarks(PILOT, [FULL_TAKE])).size).toBe(0);
  });

  it('marks nothing when standings are unavailable or fail to load', async () => {
    mocks.standings.mockResolvedValue({ entries: [], available: false });
    expect((await loadReprocessingTaxMarks(PILOT, [FULL_TAKE])).size).toBe(0);
    mocks.standings.mockRejectedValue(new Error('offline'));
    expect((await loadReprocessingTaxMarks(PILOT, [FULL_TAKE])).size).toBe(0);
  });
});
