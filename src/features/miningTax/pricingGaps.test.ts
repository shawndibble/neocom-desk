import { describe, expect, it } from 'vitest';
import type { TradeHub } from '@/market/hubs';
import type { DisplayRow } from './groupRows';
import { findPricingGaps, unpricedByHub } from './pricingGaps';

type HubId = TradeHub['id'];

const A = 1;
const B = 2;

function displayRow(key: string, date: string, status: DisplayRow['status'] = 'unassigned') {
  return {
    key,
    status,
    assignment: null,
    row: {
      unassignedOreLines: [
        { typeId: A, quantity: 5 },
        { typeId: B, quantity: 5 },
      ],
      entry: {
        characterId: 1,
        date,
        solarSystemId: 1,
        oreLines: [
          { typeId: A, quantity: 5 },
          { typeId: B, quantity: 5 },
        ],
      },
    },
  } as unknown as DisplayRow;
}

const lookups = {
  hubIdOf: (): HubId => 'jita',
  pricesAt: (_hub: HubId, date: string) =>
    new Map([
      [A, date === '2026-09-01' ? 0 : 10],
      [B, 4],
    ]),
  sellFallbackAt: (_hub: HubId, date: string) => new Set(date === '2026-09-02' ? [B] : []),
};

describe('findPricingGaps', () => {
  it('reports the entries with an unpriced or sell-priced ore, and only those', () => {
    const rows = [
      displayRow('r1', '2026-09-01'),
      displayRow('r2', '2026-09-02'),
      displayRow('r3', '2026-09-03'),
    ];
    const gaps = findPricingGaps(rows, lookups);
    expect(gaps.map((g) => g.row.key)).toEqual(['r1', 'r2']);
    expect(gaps[0]).toMatchObject({ unpriced: [A], sellFallback: [] });
    expect(gaps[1]).toMatchObject({ unpriced: [], sellFallback: [B] });
  });

  it('skips dismissed rows — they owe nothing', () => {
    expect(findPricingGaps([displayRow('r1', '2026-09-01', 'dismissed')], lookups)).toEqual([]);
  });

  it('reads each row at its own hub and date', () => {
    const seen: [string | undefined, string][] = [];
    findPricingGaps([displayRow('r1', '2026-09-03')], {
      hubIdOf: () => 'hek',
      pricesAt: (hub, date) => {
        seen.push([hub, date]);
        return new Map([
          [A, 1],
          [B, 1],
        ]);
      },
      sellFallbackAt: () => new Set(),
    });
    expect(seen).toEqual([['hek', '2026-09-03']]);
  });

  it("checks only the ore an Assignment owns, not the whole entry's", () => {
    const dr = displayRow('r1', '2026-09-01');
    (dr as { assignment: unknown }).assignment = { oreLines: [{ typeId: B, quantity: 5 }] };
    expect(findPricingGaps([dr], lookups)).toEqual([]);
  });

  it('also reports a gap on a joined group’s non-primary member, at that member’s own hub', () => {
    const primary = displayRow('g', '2026-09-03');
    const other = displayRow('x', '2026-09-01');
    (primary as { groupMembers: unknown }).groupMembers = [
      { row: other.row, assignment: { payeeId: 'p2', oreLines: other.row.entry.oreLines } },
    ];
    const hubs: (string | undefined)[] = [];
    const gaps = findPricingGaps([primary], {
      ...lookups,
      hubIdOf: (a) => {
        const payeeId = (a as { payeeId?: string } | null)?.payeeId;
        hubs.push(payeeId);
        return 'jita';
      },
    });
    expect(gaps).toHaveLength(1);
    expect(gaps[0].row.key).toBe('g');
    expect(gaps[0].unpriced).toEqual([A]);
    expect(hubs).toEqual([undefined, 'p2']);
  });

  it('keys each unpriced ore by the hub of the member it was mined under', () => {
    const primary = displayRow('g', '2026-09-01');
    const other = displayRow('x', '2026-09-01');
    (primary as { groupMembers: unknown }).groupMembers = [
      { row: other.row, assignment: { payeeId: 'amarr', oreLines: other.row.entry.oreLines } },
    ];
    const gaps = findPricingGaps([primary], {
      ...lookups,
      hubIdOf: (a) => (a as { payeeId?: HubId } | null)?.payeeId ?? 'jita',
      pricesAt: (hub) =>
        new Map([
          [A, hub === 'jita' ? 0 : 10],
          [B, hub === 'amarr' ? 0 : 4],
        ]),
    });
    expect(unpricedByHub(gaps)).toEqual(
      new Map([
        ['jita', new Set([A])],
        ['amarr', new Set([B])],
      ])
    );
  });

  it('keys nothing for a dismissed row', () => {
    expect(
      unpricedByHub(findPricingGaps([displayRow('r1', '2026-09-01', 'dismissed')], lookups))
    ).toEqual(new Map());
  });

  it('merges the same hub across rows and leaves sell-priced ore out', () => {
    const gaps = findPricingGaps(
      [displayRow('r1', '2026-09-01'), displayRow('r2', '2026-09-02')],
      lookups
    );
    expect(unpricedByHub(gaps)).toEqual(new Map([['jita', new Set([A])]]));
  });
});
