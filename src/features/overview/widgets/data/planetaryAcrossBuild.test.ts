import { beforeAll, describe, expect, it } from 'vitest';
import { buildView, feedsOf, kindSumsAcrossCharacters, allKindIds, ensureBuilders } from './models';
import type { BuildContext, FeedState } from './types';
import type { PlanetaryBoardData } from '../../data/boardData';
import { groupColoniesIntoBatches } from '@/engine/pi/colonyBatches';

beforeAll(() => ensureBuilders(allKindIds()));

const NOW = Date.parse('2026-10-11T12:00:00Z');
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;
const ctx = (patch: Partial<BuildContext> = {}): BuildContext => ({
  t,
  now: NOW,
  activeCharacterId: 1,
  scopeAll: true,
  notTrainingAlert: false,
  range: 30,
  ...patch,
});
const ok = <T>(data: T): FeedState<T> => ({ data, error: false, loading: false });
const colonies = [
  {
    planetId: 7,
    name: 'Efa I',
    status: { idle: false, soonestExpiryMs: NOW + 3_600_000 },
    programCount: 2,
    ownerId: 22,
    ownerName: 'Pilot Two',
  },
  {
    planetId: 7,
    name: 'Efa I',
    status: { idle: false, soonestExpiryMs: NOW + 7_200_000 },
    programCount: 1,
    ownerId: 33,
    ownerName: 'Pilot Three',
  },
];
const board: PlanetaryBoardData = {
  batches: groupColoniesIntoBatches(colonies as never, (c) => c.status as never, NOW),
  colonyCount: 2,
  programCount: 3,
  needsReauth: false,
  fetchedAt: new Date(NOW),
  loadedAt: NOW,
};

describe('Planetary across every Character', () => {
  it('reads its own feed when scoped to All', () => {
    expect(kindSumsAcrossCharacters('planetary')).toBe(true);
    expect(feedsOf('planetary', undefined, true)).toEqual(['planetaryAll']);
    expect(feedsOf('planetary')).toEqual(['planetary']);
  });

  it('names each colony by its owner and keeps a shared planet as two rows', () => {
    const view = buildView('planetary', { planetaryAll: ok(board) }, ctx());
    const cells = view.table?.rows.map((row) => row.cells[0]);
    expect(cells).toEqual(['Efa I · Pilot Two', 'Efa I · Pilot Three']);
    expect(new Set(view.table?.rows.map((row) => row.key)).size).toBe(2);
    expect(view.number.secondary?.text).toBeDefined();
  });
});

describe('Planetary charts per size', () => {
  const H = 3_600_000;
  const colony = (
    planetId: number,
    name: string,
    programs: { startMs?: number; endMs: number }[] | undefined,
    owner?: { ownerId: number; ownerName: string }
  ) => ({
    planetId,
    name,
    status: {
      idle: (programs ?? []).some((p) => p.endMs <= NOW),
      soonestExpiryMs: programs?.length ? Math.min(...programs.map((p) => p.endMs)) : null,
    },
    programCount: programs?.length ?? 0,
    programs,
    ...owner,
  });
  const boardOf = (list: ReturnType<typeof colony>[]): PlanetaryBoardData => ({
    batches: groupColoniesIntoBatches(list, (c) => c.status, NOW),
    colonyCount: list.length,
    programCount: list.reduce((sum, c) => sum + c.programCount, 0),
    needsReauth: false,
    fetchedAt: new Date(NOW),
    loadedAt: NOW,
  });
  const three = () => [
    colony(1, 'Efa IV', [{ startMs: NOW - 18 * H, endMs: NOW + 6 * H }]),
    colony(2, 'Efa VII', [
      { startMs: NOW - 50 * H, endMs: NOW + 22 * H },
      { startMs: NOW - 50 * H, endMs: NOW + 22 * H },
    ]),
    colony(3, 'Efa II', []),
  ];
  const charts = (list: ReturnType<typeof colony>[]) =>
    buildView('planetary', { planetary: ok(boardOf(list)) }, ctx({ scopeAll: false })).charts!;

  it('rings the soonest extractor by the share of its program run, at Small', () => {
    const ring = charts(three()).S;
    if (ring?.kind !== 'ring') throw new Error('ring');
    expect(ring.fraction).toBeCloseTo(0.75);
    expect(ring.color).toBe('warning');
    expect(ring.lines[0]).toBe('Efa IV');
  });

  it('draws time left against each colony’s program length at Medium', () => {
    const bullet = charts(three()).M;
    if (bullet?.kind !== 'bullet') throw new Error('bullet');
    expect(bullet.rows.map((r) => [r.label, r.value / H, r.max / H])).toEqual([
      ['Efa IV', 6, 24],
      ['Efa VII', 22, 72],
      ['Efa II', 0, 1 / H],
    ]);
    expect(bullet.rows[2]!.text).toBe('overview.widgets.planetary.state.idle');
  });

  it('draws a lane per colony with one bar per program run at Large and Full', () => {
    const all = charts(three());
    for (const size of ['L', 'F'] as const) {
      const timeline = all[size];
      if (timeline?.kind !== 'timeline') throw new Error('timeline');
      expect(timeline.lanes.map((lane) => lane.label)).toEqual(['Efa IV', 'Efa VII', 'Efa II']);
      expect(timeline.lanes[1]!.marks).toHaveLength(1);
      expect(timeline.lanes[1]!.marks[0]!.label).toContain('"count":2');
      expect(timeline.lanes[2]!.detail).toBe('overview.widgets.planetary.state.idle');
    }
  });

  it('draws no ring or bars against a program with no known start', () => {
    const all = charts([colony(1, 'Efa IV', [{ endMs: NOW + 6 * H }])]);
    expect(all.S).toBeUndefined();
    expect(all.M).toBeUndefined();
    const timeline = all.L;
    if (timeline?.kind !== 'timeline') throw new Error('timeline');
    expect(timeline.lanes[0]!.marks[0]!.startMs).toBeUndefined();
  });

  it('draws no timeline when the feed has no program spans', () => {
    const all = charts([colony(1, 'Efa IV', undefined)]);
    expect(all.L).toBeUndefined();
    expect(all.F).toBeUndefined();
  });

  it('names colonies without their owner on All characters with one Character', () => {
    const owner = { ownerId: 22, ownerName: 'Pilot Two' };
    const list = three().map((c) => ({ ...c, ownerId: owner.ownerId, ownerName: owner.ownerName }));
    const view = buildView('planetary', { planetaryAll: ok(boardOf(list)) }, ctx());
    expect(view.table?.rows.map((row) => row.cells[0])).toEqual(['Efa IV', 'Efa VII', 'Efa II']);
    const timeline = view.charts?.L;
    if (timeline?.kind !== 'timeline') throw new Error('timeline');
    expect(timeline.lanes.map((lane) => lane.label)).toEqual(['Efa IV', 'Efa VII', 'Efa II']);
  });

  it('draws Full as a storage panel per colony and adds Storage to the Table once storage is read', () => {
    const list = three().map((c, i) => ({
      ...c,
      storage: { usedM3: [9_300, 1_000, 0][i]!, capacityM3: [10_000, 22_000, 0][i]! },
    }));
    const view = buildView('planetary', { planetary: ok(boardOf(list)) }, ctx({ scopeAll: false }));
    const full = view.charts?.F;
    if (full?.kind !== 'multiples') throw new Error('multiples');
    expect(full.panels.map((panel) => [panel.title, panel.rows[1]!.text])).toEqual([
      ['Efa IV', 'overview.widgets.planetary.storage.percent{"percent":93}'],
      ['Efa VII', 'overview.widgets.planetary.storage.percent{"percent":4}'],
      ['Efa II', 'overview.widgets.planetary.storage.none'],
    ]);
    expect(view.table?.columns.at(-1)?.key).toBe('storage');
    expect(view.table?.rows[0]!.cells.at(-1)).toBe(
      'overview.widgets.planetary.storage.percent{"percent":93}'
    );
  });

  it('keeps the Table without a Storage column for a board cached before storage was read', () => {
    const view = buildView(
      'planetary',
      { planetary: ok(boardOf(three())) },
      ctx({ scopeAll: false })
    );
    expect(view.table?.columns.map((column) => column.key)).not.toContain('storage');
  });
});
