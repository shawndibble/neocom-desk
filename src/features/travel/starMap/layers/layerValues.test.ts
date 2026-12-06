import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { SHIP_KILL_BUCKETS } from '@/engine/starMap/countScale';
import { SOV_HUES } from '@/engine/starMap/layerScales';
import type { MapSystem } from '@/engine/starMap/model';
import { TEXT } from '../canvasKit';

const resolveNames = vi.fn();
vi.mock('@/features/character/names', () => ({
  resolveNames: (ids: readonly number[]) => resolveNames(ids),
}));
const sovClaims = vi.hoisted(() => ({ data: { solar_systems: [] as unknown[] } }));
vi.mock('@/esi/cache', async (original) => ({
  ...(await original<typeof import('@/esi/cache')>()),
  loadWithCache: async () => ({ data: sovClaims.data, fetchedAt: new Date(0) }),
}));

const { default: shipKills } = await import('./shipKillsLayer');
const { default: factionWarfare } = await import('./fwLayer');
const { default: sov, loadSov } = await import('./sovLayer');
const { withHidden } = await import('./withHidden');

const system = {} as MapSystem;

beforeEach(() => {
  resolveNames.mockReset();
});

describe('Ship + pod kills', () => {
  it('buckets the dot and the heat cloud on ship and pod kills together, ringing pods', () => {
    const value = { shipKills: 1, podKills: 2, npcKills: 0 };
    const dot = shipKills.dot(system, value);
    expect(dot.fill).toBe(SHIP_KILL_BUCKETS[2].color);
    expect(dot.ring).toBeDefined();
    expect(shipKills.heat?.(system, value)?.step).toBe(2);
  });
});

describe('Faction warfare', () => {
  it('names the occupier beside the contested share', () => {
    expect(
      factionWarfare.figure?.(system, { faction: 'caldari', contested: 34, vulnerable: false })
        ?.text
    ).toBe('Caldari · 34% contested');
  });

  it('rings a vulnerable system in white, says so in its figure, and names the ring in the legend', () => {
    const value = { faction: 'caldari', contested: 100, vulnerable: true };
    const dot = factionWarfare.dot(system, value);
    expect(dot.ring).toBe(TEXT);
    expect(dot.r).toBeGreaterThan(
      factionWarfare.dot(system, { ...value, contested: 90, vulnerable: false }).r
    );
    expect(factionWarfare.figure?.(system, value)?.text).toBe(
      'Caldari · 100% contested · Vulnerable'
    );
    const legend = factionWarfare.legend(
      { values: new Map(), fetchedAt: null, status: 'ready' },
      i18n.t
    );
    expect(legend).toContainEqual({ color: TEXT, ring: true, label: 'Vulnerable' });
  });
});

describe('Sov holder', () => {
  const claim = (systemId: number, allianceId: number) => ({
    solar_system_id: systemId,
    claim: { alliance: { alliance_id: allianceId } },
  });

  beforeEach(() => {
    sovClaims.data.solar_systems = [
      ...Array.from({ length: 21 }, (_, i) => claim(30000001 + i, 99000001 + i)),
      ...Array.from({ length: 20 }, (_, i) => claim(30000101 + i, 99000001 + i)),
      { solar_system_id: 30000200 },
    ];
  });

  it("names a small holder outside the twenty largest, so a held system never reads 'None'", async () => {
    resolveNames.mockImplementation(async (ids: readonly number[]) => {
      expect(ids).toContain(99000021);
      return new Map([[99000021, 'Small Holders']]);
    });
    const { values } = await loadSov();
    expect(values.get(30000021)?.rank).toBeNull();
    expect(sov.figure?.(system, values.get(30000021))?.text).toBe('Small Holders');
    expect(sov.figure?.(system, values.get(30000002))?.text).toBe('Other alliance');
    expect(sov.figure?.(system, values.get(30000200))).toBeNull();
  });

  it("reads 'Unknown alliance' when name lookup fails", async () => {
    resolveNames.mockRejectedValue(new Error('offline'));
    const { values } = await loadSov();
    expect(sov.figure?.(system, values.get(30000011))?.text).toBe('Unknown alliance');
  });

  it('fills the ten largest holders and rings the next ten in the same hues', async () => {
    resolveNames.mockResolvedValue(new Map());
    const { values } = await loadSov();
    expect(sov.dot(system, values.get(30000001))).toMatchObject({ fill: SOV_HUES[0] });
    expect(sov.dot(system, values.get(30000011))).toMatchObject({
      fill: null,
      ring: SOV_HUES[0],
    });
  });

  it('gives a region to the largest holder still shown when its main holder is hidden', async () => {
    resolveNames.mockResolvedValue(new Map());
    const { values } = await loadSov();
    const data = { values, fetchedAt: null, status: 'ready' as const };
    const inRegion = (id: number) => ({ id, regionId: 1 }) as MapSystem;
    const systems = [30000001, 30000101, 30000002].map(inRegion);
    expect(sov.regionTint?.(data, systems).get(1)).toBe(SOV_HUES[0]);
    const shown = withHidden(sov, new Set(['99000001']));
    expect(shown.regionTint?.(data, systems).get(1)).toBe(SOV_HUES[1]);
  });

  it('keys every legend entry so it can be hidden, ringing the second ten', async () => {
    resolveNames.mockResolvedValue(new Map());
    const { values } = await loadSov();
    const legend = sov.legend({ values, fetchedAt: null, status: 'ready' }, i18n.t);
    expect(legend).toHaveLength(22);
    expect(legend[0]).toMatchObject({ key: '99000001', color: SOV_HUES[0] });
    expect(legend[0].ring).toBeFalsy();
    expect(legend[10]).toMatchObject({ key: '99000011', color: SOV_HUES[0], ring: true });
    expect(legend.slice(20).map((e) => e.key)).toEqual(['other', 'none']);
    expect(sov.legendKey?.(values.get(30000011))).toBe('99000011');
    expect(sov.legendKey?.(values.get(30000021))).toBe('other');
    expect(sov.legendKey?.(undefined)).toBe('none');
  });
});
