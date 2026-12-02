import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { SHIP_KILL_BUCKETS } from '@/engine/starMap/countScale';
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
      ...Array.from({ length: 11 }, (_, i) => claim(30000001 + i, 99000001 + i)),
      ...Array.from({ length: 10 }, (_, i) => claim(30000101 + i, 99000001 + i)),
      { solar_system_id: 30000200 },
    ];
  });

  it("names a small holder outside the ten largest, so a held system never reads 'None'", async () => {
    resolveNames.mockImplementation(async (ids: readonly number[]) => {
      expect(ids).toContain(99000011);
      return new Map([[99000011, 'Small Holders']]);
    });
    const { values } = await loadSov();
    expect(sov.figure?.(system, values.get(30000011))?.text).toBe('Small Holders');
    expect(sov.figure?.(system, values.get(30000002))?.text).toBe('Other alliance');
    expect(sov.figure?.(system, values.get(30000200))).toBeNull();
  });

  it("reads 'Unknown alliance' when name lookup fails", async () => {
    resolveNames.mockRejectedValue(new Error('offline'));
    const { values } = await loadSov();
    expect(sov.figure?.(system, values.get(30000011))?.text).toBe('Unknown alliance');
  });
});
