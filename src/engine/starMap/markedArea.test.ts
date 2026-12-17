import { describe, expect, it } from 'vitest';
import { areaSystems } from './markedArea';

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
