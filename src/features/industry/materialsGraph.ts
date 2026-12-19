import type { ResolvedMaterial } from '@/engine/industry/materialResolution';
import type { MakeMethod } from '@/engine/industry/makeOrBuy';
import type { AcquisitionTier, MaterialCostLine } from '@/engine/industry/types';
import {
  buildRecipe,
  materialTableRows,
  planRootInputs,
  type BuildRecipe,
  type BuildRecipeInput,
  type MaterialTableRow,
} from './subBuildPlan';

export const ROOT = 0;

export type GraphLine = MaterialCostLine & { acquisitionTier?: AcquisitionTier };

export interface GraphEdge {
  line: GraphLine;
  built: boolean;
}

export interface BuiltNode {
  typeID: number;
  row: MaterialTableRow;
  recipe: BuildRecipe;
  line: GraphLine;
  inputs: readonly GraphEdge[];
  stage: number;
  consumers: readonly number[];
}

export interface MaterialsGraph {
  rootInputs: readonly GraphEdge[];
  nodes: ReadonlyMap<number, BuiltNode>;
  rootStage: number;
  consumersOf: ReadonlyMap<number, ReadonlySet<number>>;
  rows: ReadonlyMap<number, MaterialTableRow>;
}

function lineOf(row: MaterialTableRow | BuildRecipeInput): GraphLine {
  return {
    typeID: row.typeID,
    baseQuantity: row.baseQuantity,
    quantity: row.quantity,
    ownedQuantity: row.ownedQuantity,
    remainingQuantity: row.remainingQuantity,
    unitPrice: row.unitPrice,
    lineCost: row.lineCost,
    unpriced: row.unpriced,
    ...(row.acquisitionTier !== undefined ? { acquisitionTier: row.acquisitionTier } : {}),
  };
}

export function buildMaterialsGraph(materials: readonly ResolvedMaterial[]): MaterialsGraph {
  const rows = new Map(materialTableRows(materials).map((row) => [row.typeID, row]));
  const recipes = new Map<number, BuildRecipe>();
  for (const row of rows.values()) {
    const recipe = buildRecipe(row);
    if (recipe) recipes.set(row.typeID, recipe);
  }

  const open = new Set<number>();
  const nodes = new Map<number, BuiltNode>();

  function edgesOf(inputs: readonly BuildRecipeInput[]): GraphEdge[] {
    return inputs.map((input) => ({
      line: lineOf(input),
      built: input.built && recipes.has(input.typeID) && !open.has(input.typeID),
    }));
  }

  function visit(typeID: number): number {
    const done = nodes.get(typeID);
    if (done) return done.stage;
    const recipe = recipes.get(typeID)!;
    open.add(typeID);
    const inputs = edgesOf(recipe.inputs);
    const stage =
      1 + Math.max(0, ...inputs.filter((e) => e.built).map((e) => visit(e.line.typeID)));
    open.delete(typeID);
    const row = rows.get(typeID)!;
    nodes.set(typeID, { typeID, row, recipe, line: lineOf(row), inputs, stage, consumers: [] });
    return stage;
  }

  const rootInputs = edgesOf(planRootInputs(materials));
  const rootStage =
    1 + Math.max(0, ...rootInputs.filter((e) => e.built).map((e) => visit(e.line.typeID)));
  for (const typeID of recipes.keys()) visit(typeID);

  const consumers = new Map<number, number[]>();
  const consumersOf = new Map<number, Set<number>>();
  function note(parent: number, edges: readonly GraphEdge[]) {
    for (const edge of edges) {
      const set = consumersOf.get(edge.line.typeID) ?? new Set<number>();
      set.add(parent);
      consumersOf.set(edge.line.typeID, set);
      if (edge.built)
        consumers.set(edge.line.typeID, [...(consumers.get(edge.line.typeID) ?? []), parent]);
    }
  }
  note(ROOT, rootInputs);
  for (const node of nodes.values()) note(node.typeID, node.inputs);

  const withConsumers = new Map<number, BuiltNode>();
  for (const [typeID, node] of nodes) {
    withConsumers.set(typeID, { ...node, consumers: consumers.get(typeID) ?? [] });
  }
  return { rootInputs, nodes: withConsumers, rootStage, consumersOf, rows };
}

export interface TreeEntry {
  key: string;
  depth: number;
  kind: 'built' | 'pointer' | 'bought';
  typeID: number;
  line: GraphLine;
  node?: BuiltNode;
  feeds: number;
  usedIn: number;
}

export interface TreeSections {
  plan: TreeEntry[];
  shared: TreeEntry[];
}

function ordered(edges: readonly GraphEdge[]): GraphEdge[] {
  const rank = (edge: GraphEdge) => (edge.built ? 0 : edge.line.acquisitionTier ? 2 : 1);
  return [...edges].sort((a, b) => rank(a) - rank(b));
}

export function treeSections(graph: MaterialsGraph): TreeSections {
  const isShared = (typeID: number) => (graph.nodes.get(typeID)?.consumers.length ?? 0) > 1;
  const usedIn = (typeID: number) => graph.consumersOf.get(typeID)?.size ?? 0;

  function emit(edges: readonly GraphEdge[], depth: number, path: string, out: TreeEntry[]): void {
    for (const edge of ordered(edges)) {
      const { typeID } = edge.line;
      const key = `${path}/${typeID}`;
      const node = graph.nodes.get(typeID);
      if (edge.built && node && isShared(typeID)) {
        out.push({
          key,
          depth,
          kind: 'pointer',
          typeID,
          line: edge.line,
          node,
          feeds: node.consumers.length,
          usedIn: usedIn(typeID),
        });
      } else if (edge.built && node) {
        out.push({
          key,
          depth,
          kind: 'built',
          typeID,
          line: edge.line,
          node,
          feeds: 1,
          usedIn: usedIn(typeID),
        });
        emit(node.inputs, depth + 1, key, out);
      } else {
        out.push({
          key,
          depth,
          kind: 'bought',
          typeID,
          line: edge.line,
          feeds: 0,
          usedIn: usedIn(typeID),
        });
      }
    }
  }

  const plan: TreeEntry[] = [];
  emit(graph.rootInputs, 1, 'root', plan);

  const shared: TreeEntry[] = [];
  const sharedNodes = [...graph.nodes.values()]
    .filter((node) => isShared(node.typeID))
    .sort((a, b) => b.stage - a.stage);
  for (const node of sharedNodes) {
    const key = `shared/${node.typeID}`;
    shared.push({
      key,
      depth: 0,
      kind: 'built',
      typeID: node.typeID,
      line: node.line,
      node,
      feeds: node.consumers.length,
      usedIn: usedIn(node.typeID),
    });
    emit(node.inputs, 1, key, shared);
  }
  return { plan, shared };
}

export interface RunJob {
  typeID: number;
  node?: BuiltNode;
  seconds: number;
  method?: MakeMethod;
  inputs: readonly GraphEdge[];
  fromStage: ReadonlyMap<number, number>;
  buyTotal: number;
  unpriced: boolean;
}

export interface RunStage {
  stage: number;
  jobs: RunJob[];
  seconds: number;
  method: MakeMethod | 'mixed' | null;
  buyTotal: number;
  unpriced: boolean;
}

export interface RunStageOptions {
  rootSeconds: number;
  rootMethod?: MakeMethod;
  methodFor: (typeID: number) => MakeMethod | undefined;
}

function jobOf(
  typeID: number,
  node: BuiltNode | undefined,
  inputs: readonly GraphEdge[],
  seconds: number,
  method: MakeMethod | undefined,
  graph: MaterialsGraph
): RunJob {
  const sorted = ordered(inputs);
  const bought = sorted.filter((edge) => !edge.built);
  return {
    typeID,
    ...(node ? { node } : {}),
    seconds,
    ...(method ? { method } : {}),
    inputs: sorted,
    fromStage: new Map(
      sorted
        .filter((e) => e.built)
        .map((e) => [e.line.typeID, graph.nodes.get(e.line.typeID)?.stage ?? 0])
    ),
    buyTotal: bought.reduce((sum, edge) => sum + edge.line.lineCost, 0),
    unpriced: bought.some((edge) => edge.line.unpriced),
  };
}

export function runStages(graph: MaterialsGraph, options: RunStageOptions): RunStage[] {
  const jobsByStage = new Map<number, RunJob[]>();
  const add = (stage: number, job: RunJob) =>
    jobsByStage.set(stage, [...(jobsByStage.get(stage) ?? []), job]);

  for (const node of graph.nodes.values()) {
    const seconds = Math.max(0, ...node.row.subBuilds.map((sub) => sub.seconds));
    add(
      node.stage,
      jobOf(node.typeID, node, node.inputs, seconds, options.methodFor(node.typeID), graph)
    );
  }
  add(
    graph.rootStage,
    jobOf(ROOT, undefined, graph.rootInputs, options.rootSeconds, options.rootMethod, graph)
  );

  return [...jobsByStage.keys()]
    .sort((a, b) => a - b)
    .map((stage) => {
      const jobs = jobsByStage.get(stage)!;
      const methods = new Set(jobs.map((job) => job.method).filter((m) => m !== undefined));
      return {
        stage,
        jobs,
        seconds: Math.max(...jobs.map((job) => job.seconds)),
        method: methods.size > 1 ? 'mixed' : (([...methods][0] as MakeMethod | undefined) ?? null),
        buyTotal: jobs.reduce((sum, job) => sum + job.buyTotal, 0),
        unpriced: jobs.some((job) => job.unpriced),
      };
    });
}
