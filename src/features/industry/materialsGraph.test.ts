import { describe, it, expect } from 'vitest';
import { ROOT, buildMaterialsGraph, runStages, treeSections } from './materialsGraph';
import {
  ACID,
  BP,
  FIBER,
  GAS,
  ORE,
  POLYMER,
  SEAL,
  UNIT,
  bought,
  built,
  sample,
} from './materialsGraphFixtures';

describe('buildMaterialsGraph', () => {
  it('finds each built item once, with every parent that consumes it', () => {
    const graph = buildMaterialsGraph(sample());

    expect([...graph.nodes.keys()].sort()).toEqual([FIBER, SEAL, UNIT, ACID].sort());
    expect(graph.nodes.get(FIBER)?.consumers.slice().sort()).toEqual([SEAL, UNIT].sort());
    expect(graph.nodes.get(SEAL)?.consumers).toEqual([ROOT]);
  });

  it('merges a shared build across parents: 5 + 7 fiber is one build of 12', () => {
    const fiber = buildMaterialsGraph(sample()).nodes.get(FIBER);

    expect(fiber?.recipe.runs).toBe(12);
    expect(fiber?.recipe.needed).toBe(12);
  });

  it('stages a build one after the deepest build it needs', () => {
    const graph = buildMaterialsGraph(sample());

    expect(graph.nodes.get(FIBER)?.stage).toBe(1);
    expect(graph.nodes.get(ACID)?.stage).toBe(1);
    expect(graph.nodes.get(SEAL)?.stage).toBe(2);
    expect(graph.rootStage).toBe(3);
  });

  it('puts the plan itself in stage one when it builds nothing', () => {
    const graph = buildMaterialsGraph([bought(ORE, 4)]);

    expect(graph.nodes.size).toBe(0);
    expect(graph.rootStage).toBe(1);
  });

  it('counts every distinct consumer of a bought item, the plan itself included', () => {
    const graph = buildMaterialsGraph(sample());

    expect(graph.consumersOf.get(ORE)?.size).toBe(3);
    expect(graph.consumersOf.get(GAS)?.size).toBe(2);
  });

  it('cuts a loop instead of recursing forever', () => {
    const loop = built(POLYMER, 1, [built(FIBER, 1, [built(POLYMER, 1, [bought(GAS, 1)])])]);
    const other = built(FIBER, 1, [built(POLYMER, 1, [bought(GAS, 1)])]);

    const graph = buildMaterialsGraph([loop, other]);

    expect(graph.nodes.get(POLYMER)?.stage).toBeGreaterThan(0);
    expect(graph.nodes.get(FIBER)?.stage).toBeGreaterThan(0);
    const builtEdges = [...graph.nodes.values()].flatMap((n) => n.inputs.filter((e) => e.built));
    expect(builtEdges.length).toBeLessThan(3);
  });
});

describe('treeSections', () => {
  it('nests a build under its only parent and points to a shared one', () => {
    const { plan } = treeSections(buildMaterialsGraph(sample()));

    const summary = plan.map((e) => `${'.'.repeat(e.depth)}${e.kind}:${e.typeID}`);
    expect(summary).toEqual([
      `.built:${SEAL}`,
      `..pointer:${FIBER}`,
      `..bought:${ORE}`,
      `..bought:${BP}`,
      `.built:${UNIT}`,
      `..pointer:${FIBER}`,
      `..bought:${ORE}`,
      `.built:${ACID}`,
      `..bought:${GAS}`,
      `.bought:${ORE}`,
    ]);
  });

  it('lists a shared build once in its own section, with its parts nested', () => {
    const { shared } = treeSections(buildMaterialsGraph(sample()));

    expect(shared.map((e) => `${'.'.repeat(e.depth)}${e.kind}:${e.typeID}`)).toEqual([
      `built:${FIBER}`,
      `.bought:${GAS}`,
    ]);
    expect(shared[0]).toMatchObject({ kind: 'built', feeds: 2 });
  });

  it('shows the numbers each parent uses on the line under it, and the merged ones on the shared build', () => {
    const { plan, shared } = treeSections(buildMaterialsGraph(sample()));

    const pointers = plan.filter((e) => e.kind === 'pointer');
    expect(pointers.map((e) => e.line.quantity)).toEqual([5, 7]);
    expect(shared[0]?.line.quantity).toBe(12);
  });

  it('marks a bought item that several parents use', () => {
    const { plan } = treeSections(buildMaterialsGraph(sample()));

    const ore = plan.filter((e) => e.typeID === ORE);
    expect(ore.every((e) => e.usedIn === 3)).toBe(true);
  });

  it('has no shared section when nothing is shared', () => {
    const { shared } = treeSections(buildMaterialsGraph([built(ACID, 1, [bought(GAS, 1)])]));

    expect(shared).toEqual([]);
  });
});

describe('runStages', () => {
  const methodFor = (typeID: number) =>
    typeID === FIBER || typeID === ACID ? 'reaction' : 'manufacturing';
  const stages = () =>
    runStages(buildMaterialsGraph(sample()), {
      rootSeconds: 600,
      rootMethod: 'manufacturing',
      methodFor,
    });

  it('runs builds stage by stage, the plan itself last', () => {
    expect(stages().map((s) => s.jobs.map((j) => j.typeID))).toEqual([
      [FIBER, ACID],
      [SEAL, UNIT],
      [ROOT],
    ]);
  });

  it('takes a stage as long as its longest job, because every job gets a free slot', () => {
    const graph = buildMaterialsGraph([
      built(FIBER, 1, [bought(GAS, 1)], 7200),
      built(ACID, 1, [bought(GAS, 1)], 3600),
    ]);

    const [first] = runStages(graph, { rootSeconds: 60, methodFor });

    expect(first?.seconds).toBe(7200);
  });

  it('labels a stage by its activity, or Mixed when its jobs differ', () => {
    const all = stages();

    expect(all[0]?.method).toBe('reaction');
    expect(all[1]?.method).toBe('manufacturing');
    const mixed = runStages(buildMaterialsGraph([built(FIBER, 1, []), built(SEAL, 1, [])]), {
      rootSeconds: 1,
      methodFor,
    });
    expect(mixed[0]?.method).toBe('mixed');
  });

  it('names where a part comes from and totals what a job buys', () => {
    const seal = stages()[1]?.jobs.find((j) => j.typeID === SEAL);

    expect(seal?.inputs.map((e) => [e.line.typeID, e.built])).toEqual([
      [FIBER, true],
      [ORE, false],
      [BP, false],
    ]);
    expect(seal?.fromStage.get(FIBER)).toBe(1);
    expect(seal?.buyTotal).toBe(4 * 10 + 100);
  });

  it('adds a stage up from what its jobs buy', () => {
    expect(stages()[0]?.buyTotal).toBe(12 * 10 + 1 * 10);
  });
});
