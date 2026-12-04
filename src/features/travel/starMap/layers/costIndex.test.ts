import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import type { MapSystem } from '@/engine/starMap/model';
import { EXORDIUM_REGION_ID } from '@/engine/industry/regionalTax';
import { COST_INDEX_BUCKETS, costIndexActivity, NPC_JOB_FEE_BUCKETS } from './costIndex';
import { NO_VALUE } from './layerParts';

const mocks = vi.hoisted(() => ({ feed: vi.fn(), npcSystems: vi.fn() }));
vi.mock('@/features/industry/marketData', () => ({ loadSystemCostIndexFeed: mocks.feed }));
vi.mock('@/market/industryFacilities', () => ({ loadNpcIndustrySystems: mocks.npcSystems }));
vi.mock('@/sde/solarSystems', () => ({
  loadSolarSystemsById: async () =>
    new Map([
      [1, { security: 0.9, regionId: 10000002 }],
      [2, { security: 0.9, regionId: 10000002 }],
      [3, { security: 0.3, regionId: EXORDIUM_REGION_ID }],
    ]),
}));

const { default: manufacturing } = await import('./manufacturingCostLayer');
const { default: reaction } = await import('./reactionCostLayer');
const { default: npcJobFee } = await import('./npcJobFeeLayer');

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
  it('shows every system ESI indexes, with or without an NPC industry station', async () => {
    const feed = await manufacturing.load();
    expect(feed.fetchedAt).toBe(FETCHED);
    expect([...feed.values]).toEqual([
      [1, 0.05],
      [2, 0.01],
      [3, 0.12],
    ]);
    expect(mocks.npcSystems).not.toHaveBeenCalled();
    expect(manufacturing.dot(system, 0.05).fill).toBe(COST_INDEX_BUCKETS[2].color);
    expect(manufacturing.dot(system, undefined)).toEqual({ fill: NO_VALUE, r: 2 });
    expect(manufacturing.figure?.(system, 0.05)?.text).toBe('5.00%');
    expect(manufacturing.figure?.(system, undefined)).toBeNull();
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
      'No cost index',
    ]);
    expect(costIndexActivity('manufacturingCost')).toBe('manufacturing');
  });
});

describe('NPC station manufacturing fee', () => {
  it('is the whole job fee at an NPC station: index, SCC surcharge, NPC tax and regional tax', async () => {
    const feed = await npcJobFee.load();
    expect(feed.fetchedAt).toBe(FETCHED);
    expect(feed.values.get(1)).toBeCloseTo(0.05 + 0.04 + 0.0025, 10);
    expect(feed.values.get(3)).toBeCloseTo(0.12 + 0.04 + 0.0025 + 0.05, 10);
    expect(npcJobFee.figure?.(system, feed.values.get(1))?.text).toBe('9.25%');
  });

  it('marks systems without an NPC industry station as unable, never cheap', async () => {
    const feed = await npcJobFee.load();
    expect(feed.values.get(2)).toBeNull();
    expect(npcJobFee.dot(system, null)).toEqual({ fill: NO_VALUE, r: 2 });
    expect(npcJobFee.figure?.(system, null)).toBeNull();
    expect(npcJobFee.dot(system, 0.0925).fill).toBe(NPC_JOB_FEE_BUCKETS[2].color);
    const legend = npcJobFee.legend(
      { values: feed.values, fetchedAt: FETCHED, status: 'ready' },
      i18n.t
    );
    expect(legend.map((entry) => entry.label)).toEqual([
      '<5.00%',
      '5.00%–7.00%',
      '7.00%–10.00%',
      '10.00%–14.00%',
      '≥14.00%',
      'No NPC industry station',
    ]);
  });

  it('has no cheaper-nearby hint, which compares raw indices', () => {
    expect(costIndexActivity('npcJobFee')).toBeNull();
  });

  it('fails rather than colouring every system when the station list cannot be read', async () => {
    mocks.npcSystems.mockResolvedValue(null);
    await expect(npcJobFee.load()).rejects.toThrow();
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
