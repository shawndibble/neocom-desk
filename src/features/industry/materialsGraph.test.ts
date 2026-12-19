import { describe, it, expect } from 'vitest';
import { ROOT, buildMaterialsGraph, runStages, treeEntries } from './materialsGraph';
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
    expect([...(graph.consumersOf.get(FIBER) ?? [])].sort()).toEqual([SEAL, UNIT].sort());
    expect([...(graph.consumersOf.get(SEAL) ?? [])]).toEqual([ROOT]);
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

    const edgeTo = (parent: number, child: number) =>
      graph.nodes.get(parent)?.inputs.find((e) => e.line.typeID === child);
    expect(edgeTo(POLYMER, FIBER)?.built).toBe(true);
    expect(edgeTo(FIBER, POLYMER)?.built).toBe(false);
    expect(graph.nodes.get(FIBER)?.stage).toBe(1);
    expect(graph.nodes.get(POLYMER)?.stage).toBe(2);
  });
});

describe('treeEntries', () => {
  const flat = (entries: ReturnType<typeof treeEntries>) =>
    entries.map((e) => `${'.'.repeat(e.depth)}${e.kind}:${e.typeID}`);

  it('nests every build under each parent that uses it, builds first, then parts, then blueprints', () => {
    const entries = treeEntries(buildMaterialsGraph(sample()));

    expect(flat(entries)).toEqual([
      `.built:${SEAL}`,
      `..built:${FIBER}`,
      `...bought:${GAS}`,
      `..bought:${ORE}`,
      `..bought:${BP}`,
      `.built:${UNIT}`,
      `..built:${FIBER}`,
      `...bought:${GAS}`,
      `..bought:${ORE}`,
      `.built:${ACID}`,
      `..bought:${GAS}`,
      `.bought:${ORE}`,
    ]);
  });

  it('gives each parent its own copy of a shared build, sized for that parent alone', () => {
    const fibers = treeEntries(buildMaterialsGraph(sample())).filter(
      (e) => e.typeID === FIBER && e.kind === 'built'
    );

    expect(fibers.map((e) => e.line.quantity)).toEqual([5, 7]);
    expect(fibers.map((e) => e.recipe?.runs)).toEqual([5, 7]);
    expect(fibers.map((e) => e.recipe?.inputs.map((i) => i.quantity))).toEqual([[5], [7]]);
  });

  it('keys a row by its path, so the same build under two parents is two rows', () => {
    const keys = treeEntries(buildMaterialsGraph(sample())).map((e) => e.key);

    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain(`root/${SEAL}/${FIBER}`);
    expect(keys).toContain(`root/${UNIT}/${FIBER}`);
  });

  it('counts the parents that use an item, for the used in marker', () => {
    const entries = treeEntries(buildMaterialsGraph(sample()));

    expect(entries.filter((e) => e.typeID === ORE).every((e) => e.usedIn === 3)).toBe(true);
    expect(entries.filter((e) => e.typeID === FIBER).every((e) => e.usedIn === 2)).toBe(true);
    expect(entries.find((e) => e.typeID === SEAL)?.usedIn).toBe(1);
  });

  it('has a recipe only on a built row', () => {
    const entries = treeEntries(buildMaterialsGraph(sample()));

    expect(entries.filter((e) => e.recipe).every((e) => e.kind === 'built')).toBe(true);
    expect(entries.filter((e) => e.kind === 'built').every((e) => e.recipe)).toBe(true);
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
