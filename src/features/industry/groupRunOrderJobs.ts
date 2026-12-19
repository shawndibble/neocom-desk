import type { BuildGroupMember } from '@/engine/industry/groupRollup';
import { buildMaterialsGraph } from './materialsGraph';
import { costLine, materialTableRows, planRootInputs, type BuildRecipeInput } from './subBuildPlan';

export interface GroupBuyLine {
  typeID: number;
  quantity: number;
  lineCost: number;
  unpriced: boolean;
}

export type GroupJob = {
  key: string;
  seconds: number;
  buy: GroupBuyLine[];
} & (
  | { kind: 'product'; name: string }
  | { kind: 'part'; typeID: number; runs: number; forProducts: number }
);

export interface GroupStage {
  stage: number;
  jobs: GroupJob[];
  seconds: number;
  buyTotal: number;
  unpriced: boolean;
}

function boughtLines(inputs: readonly BuildRecipeInput[]): GroupBuyLine[] {
  return inputs.flatMap((input) => {
    if (input.built) return [];
    const { typeID, remainingQuantity, lineCost, unpriced } = costLine(input);
    return remainingQuantity > 0
      ? [{ typeID, quantity: remainingQuantity, lineCost, unpriced }]
      : [];
  });
}

export function groupRunStages(members: readonly BuildGroupMember[]): GroupStage[] {
  const built = members.filter((member) => !member.bought);
  const graph = buildMaterialsGraph(built.flatMap((member) => member.result.materials));
  const partsByMember = built.map(
    (member) =>
      new Set(
        materialTableRows(member.result.materials)
          .filter((row) => row.subBuilds.length > 0)
          .map((row) => row.typeID)
      )
  );

  const jobs: { stage: number; job: GroupJob }[] = [...graph.nodes.values()].map((node) => ({
    stage: node.stage,
    job: {
      kind: 'part',
      key: `part:${node.typeID}`,
      typeID: node.typeID,
      runs: node.recipe.runs,
      forProducts: partsByMember.filter((parts) => parts.has(node.typeID)).length,
      seconds: node.recipe.seconds,
      buy: boughtLines(node.recipe.inputs),
    },
  }));
  for (const member of built) {
    const inputs = planRootInputs(member.result.materials);
    const inputStages = inputs.map((input) =>
      input.built ? (graph.nodes.get(input.typeID)?.stage ?? 0) : 0
    );
    jobs.push({
      stage: 1 + Math.max(0, ...inputStages),
      job: {
        kind: 'product',
        key: `plan:${member.planId}`,
        name: member.planName,
        seconds: member.result.seconds,
        buy: boughtLines(inputs),
      },
    });
  }

  const byStage = new Map<number, GroupJob[]>();
  for (const { stage, job } of jobs) byStage.set(stage, [...(byStage.get(stage) ?? []), job]);
  return [...byStage]
    .sort(([a], [b]) => a - b)
    .map(([stage, stageJobs]) => {
      const bought = stageJobs.flatMap((job) => job.buy);
      return {
        stage,
        jobs: stageJobs,
        seconds: Math.max(...stageJobs.map((job) => job.seconds)),
        buyTotal: bought.reduce((sum, line) => sum + line.lineCost, 0),
        unpriced: bought.some((line) => line.unpriced),
      };
    });
}
