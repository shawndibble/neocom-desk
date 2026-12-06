import { describe, expect, it } from 'vitest';
import { neighbourSystems } from './neighbourSystems';

const systems = new Map([
  [1, { id: 1, name: 'Lansez', security: 0.7 }],
  [2, { id: 2, name: 'Mamenkhan', security: 0.6 }],
  [3, { id: 3, name: 'Aivonen', security: 0.8 }],
]);

describe('neighbourSystems', () => {
  it('lists the systems a gate leads to, by name', () => {
    const graph = new Map([[1, [2, 3]]]);
    expect(neighbourSystems(graph, systems, 1).map((s) => s.name)).toEqual([
      'Aivonen',
      'Mamenkhan',
    ]);
  });

  it('skips a neighbour the system table does not know', () => {
    const graph = new Map([[1, [2, 99]]]);
    expect(neighbourSystems(graph, systems, 1).map((s) => s.id)).toEqual([2]);
  });

  it('is empty for a system with no gates', () => {
    expect(neighbourSystems(new Map(), systems, 1)).toEqual([]);
  });
});
