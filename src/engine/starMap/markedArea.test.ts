import { describe, expect, it } from 'vitest';
import { areaActivity, areaSystems, quietestFirst } from './markedArea';

const graph = new Map<number, readonly number[]>([
  [1, [2, 3]],
  [2, [1, 4]],
  [3, [1]],
  [4, [2, 5]],
  [5, [4, 6]],
  [6, [5]],
]);

describe('areaSystems', () => {
  it('holds the centre and every system within the radius, by stargate jumps', () => {
    expect([...areaSystems(graph, 1, 2)]).toEqual([
      [1, 0],
      [2, 1],
      [3, 1],
      [4, 2],
    ]);
  });

  it('is the centre alone at radius 0', () => {
    expect([...areaSystems(graph, 4, 0)]).toEqual([[4, 0]]);
  });

  it('is empty for a centre the gate graph does not hold', () => {
    expect(areaSystems(graph, 99, 2).size).toBe(0);
  });
});

describe('areaActivity', () => {
  const area = areaSystems(graph, 1, 1);

  it('reads a system missing from a loaded feed as zero', () => {
    const rows = areaActivity(area, {
      kills: new Map([[2, { shipKills: 1, podKills: 2, npcKills: 40 }]]),
      jumps: new Map([[1, 12]]),
      fromYou: new Map([
        [1, 4],
        [2, 5],
        [3, 3],
      ]),
    });
    expect(rows).toEqual([
      { systemId: 1, fromCentre: 0, npcKills: 0, shipKills: 0, jumps: 12, fromYou: 4 },
      { systemId: 2, fromCentre: 1, npcKills: 40, shipKills: 3, jumps: 0, fromYou: 5 },
      { systemId: 3, fromCentre: 1, npcKills: 0, shipKills: 0, jumps: 0, fromYou: 3 },
    ]);
  });

  it('leaves a figure unknown when its feed is unavailable', () => {
    const rows = areaActivity(area, { kills: null, jumps: null, fromYou: new Map([[1, 0]]) });
    expect(rows[1]).toEqual({
      systemId: 2,
      fromCentre: 1,
      npcKills: null,
      shipKills: null,
      jumps: null,
      fromYou: null,
    });
  });
});

describe('quietestFirst', () => {
  it('orders by NPC kills, then ship kills, then jumps, unknown last', () => {
    const row = (systemId: number, npcKills: number | null, shipKills = 0, jumps = 0) => ({
      systemId,
      fromCentre: 0,
      npcKills,
      shipKills,
      jumps,
      fromYou: null,
    });
    const sorted = quietestFirst([
      row(1, 10),
      row(2, null),
      row(3, 0, 5),
      row(4, 0, 0, 9),
      row(5, 0),
    ]);
    expect(sorted.map((r) => r.systemId)).toEqual([5, 4, 3, 1, 2]);
  });
});
