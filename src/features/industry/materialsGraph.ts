import type { ResolvedMaterial } from '@/engine/industry/materialResolution';
import type { MakeMethod } from '@/engine/industry/makeOrBuy';
import type { AcquisitionTier } from '@/engine/industry/types';
import {
  buildRecipe,
  costLine,
  materialRow,
  materialTableRows,
  planRootInputs,
  type BuildRecipe,
  type BuildRecipeInput,
  type CostLine,
  type MaterialTableRow,
} from './subBuildPlan';

export const ROOT = 0;

export type GraphLine = CostLine;

export interface GraphEdge {
  line: GraphLine;
  built: boolean;
}

export interface BuiltNode {
  typeID: number;
  row: MaterialTableRow;
  recipe: BuildRecipe;
  inputs: readonly GraphEdge[];
  stage: number;
}

export interface MaterialsGraph {
  resolved: readonly ResolvedMaterial[];
  rootInputs: readonly GraphEdge[];
  nodes: ReadonlyMap<number, BuiltNode>;
  rootStage: number;
  consumersOf: ReadonlyMap<number, ReadonlySet<number>>;
  rows: ReadonlyMap<number, MaterialTableRow>;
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
      line: costLine(input),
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
    nodes.set(typeID, { typeID, row, recipe, inputs, stage });
    return stage;
  }

  const rootInputs = edgesOf(planRootInputs(materials));
  const rootStage =
    1 + Math.max(0, ...rootInputs.filter((e) => e.built).map((e) => visit(e.line.typeID)));
  for (const typeID of recipes.keys()) visit(typeID);

  const consumersOf = new Map<number, Set<number>>();
  function note(parent: number, edges: readonly GraphEdge[]) {
    for (const edge of edges) {
      const set = consumersOf.get(edge.line.typeID) ?? new Set<number>();
      set.add(parent);
      consumersOf.set(edge.line.typeID, set);
    }
  }
  note(ROOT, rootInputs);
  for (const node of nodes.values()) note(node.typeID, node.inputs);

  return { resolved: materials, rootInputs, nodes, rootStage, consumersOf, rows };
}

export interface TreeEntry {
  key: string;
  depth: number;
  kind: 'built' | 'bought';
  typeID: number;
  line: GraphLine;
  recipe?: BuildRecipe;
  usedIn: number;
}

function rank(built: boolean, acquisitionTier: AcquisitionTier | undefined): number {
  return built ? 0 : acquisitionTier ? 2 : 1;
}

function ordered(edges: readonly GraphEdge[]): GraphEdge[] {
  const byRank = (edge: GraphEdge) => rank(edge.built, edge.line.acquisitionTier);
  return [...edges].sort((a, b) => byRank(a) - byRank(b));
}

export function treeEntries(graph: MaterialsGraph): TreeEntry[] {
  const usedIn = (typeID: number) => graph.consumersOf.get(typeID)?.size ?? 0;
  const entries: TreeEntry[] = [];

  function emit(materials: readonly ResolvedMaterial[], depth: number, path: string): void {
    const byRank = (material: ResolvedMaterial) =>
      rank(material.subBuild !== undefined, material.acquisitionTier);
    for (const material of [...materials].sort((a, b) => byRank(a) - byRank(b))) {
      const { typeID } = material;
      const key = `${path}/${typeID}`;
      const base = { key, depth, typeID, line: costLine(material), usedIn: usedIn(typeID) };
      const recipe = material.subBuild ? buildRecipe(materialRow(material)) : null;
      if (material.subBuild && recipe) {
        entries.push({ ...base, kind: 'built', recipe });
        emit(material.subBuild.inputs, depth + 1, key);
      } else {
        entries.push({ ...base, kind: 'bought' });
      }
    }
  }

  emit(graph.resolved, 1, 'root');
  return entries;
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
