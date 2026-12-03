import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import type { MapSystem } from '@/engine/starMap/model';
import { COST_INDEX_BUCKETS } from './costIndex';
import { NO_VALUE } from './layerParts';

const mocks = vi.hoisted(() => ({ feed: vi.fn(), npcSystems: vi.fn() }));
vi.mock('@/features/industry/marketData', () => ({ loadSystemCostIndexFeed: mocks.feed }));
vi.mock('@/market/industryFacilities', () => ({ loadNpcIndustrySystems: mocks.npcSystems }));
vi.mock('@/sde/solarSystems', () => ({
  loadSolarSystemsById: async () =>
    new Map([
      [1, { security: 0.9 }],
      [2, { security: 0.9 }],
      [3, { security: 0.3 }],
    ]),
}));

const { default: manufacturing } = await import('./manufacturingCostLayer');
const { default: reaction } = await import('./reactionCostLayer');

const FETCHED = new Date(Date.UTC(2026, 11, 3));
const system = {} as MapSystem;

beforeEach(() => {
  mocks.feed.mockReset().mockResolvedValue({
    values: new Map([
      [1, 0.05],
      [2, 0.01],
      [3, 0.12],
    ]),
    fetchedAt: FETCHED,
  });
  mocks.npcSystems.mockReset().mockResolvedValue(new Set([1, 3]));
});

describe('Manufacturing cost index', () => {
  it('buckets systems with an NPC industry station and marks the rest as unable, never cheap', async () => {
    const feed = await manufacturing.load();
    expect(feed.fetchedAt).toBe(FETCHED);
    expect([...feed.values]).toEqual([
      [1, 0.05],
      [2, null],
      [3, 0.12],
    ]);
    expect(manufacturing.dot(system, 0.05).fill).toBe(COST_INDEX_BUCKETS[2].color);
    expect(manufacturing.dot(system, null)).toEqual({ fill: NO_VALUE, r: 2 });
    expect(manufacturing.figure?.(system, 0.05)?.text).toBe('5.00%');
    expect(manufacturing.figure?.(system, null)).toBeNull();
    const legend = manufacturing.legend(
      { values: feed.values, fetchedAt: FETCHED, status: 'ready' },
      i18n.t
    );
    expect(legend.map((entry) => entry.label)).toEqual([
      '<2.00%',
      '2.00%–4.00%',
      '4.00%–7.00%',
      '7.00%–10.00%',
      '≥10.00%',
      'No NPC industry station',
    ]);
  });

  it('fails rather than colouring every system when the station list cannot be read', async () => {
    mocks.npcSystems.mockResolvedValue(null);
    await expect(manufacturing.load()).rejects.toThrow();
  });
});

describe('Reaction cost index', () => {
  it('marks highsec as unable to react, without reading the station list', async () => {
    const feed = await reaction.load();
    expect([...feed.values]).toEqual([
      [1, null],
      [2, null],
      [3, 0.12],
    ]);
    expect(mocks.npcSystems).not.toHaveBeenCalled();
    expect(
      reaction.legend({ values: feed.values, fetchedAt: FETCHED, status: 'ready' }, i18n.t).at(-1)
        ?.label
    ).toBe('Highsec: no reactions');
  });

  it('fails when ESI has no cost indices', async () => {
    mocks.feed.mockResolvedValue(null);
    await expect(reaction.load()).rejects.toThrow();
  });
});
