import type { BuildGroupMember } from '@/engine/industry/groupRollup';
import { buildMaterialsGraph, ROOT, runStages } from './materialsGraph';

export interface GroupBuyLine {
  typeID: number;
  quantity: number;
  lineCost: number;
  unpriced: boolean;
}

export interface GroupJob {
  key: string;
  typeID: number | null;
  name: string | null;
  forProducts: number;
  seconds: number;
  buy: GroupBuyLine[];
}

export interface GroupStage {
  stage: number;
  jobs: GroupJob[];
  seconds: number;
  buyTotal: number;
  unpriced: boolean;
}

export function groupRunStages(members: readonly BuildGroupMember[]): GroupStage[] {
  const jobs = new Map<string, GroupJob & { stage: number }>();
  for (const member of members) {
    if (member.bought) continue;
    const graph = buildMaterialsGraph(member.result.materials);
    const stages = runStages(graph, {
      rootSeconds: member.result.seconds,
      methodFor: () => undefined,
    });
    for (const { stage, jobs: own } of stages) {
      for (const job of own) {
        const root = job.typeID === ROOT;
        const key = root ? `plan:${member.planId}` : `type:${job.typeID}`;
        const merged = jobs.get(key) ?? {
          key,
          typeID: root ? null : job.typeID,
          name: root ? member.planName : null,
          forProducts: 0,
          seconds: 0,
          buy: [],
          stage,
        };
        merged.stage = Math.max(merged.stage, stage);
        merged.forProducts += 1;
        merged.seconds += job.seconds;
        for (const { line, built } of job.inputs) {
          if (built) continue;
          const existing = merged.buy.find((entry) => entry.typeID === line.typeID);
          if (existing) {
            existing.quantity += line.quantity;
            existing.lineCost += line.lineCost;
            existing.unpriced ||= line.unpriced;
          } else {
            const { typeID, quantity, lineCost, unpriced } = line;
            merged.buy.push({ typeID, quantity, lineCost, unpriced });
          }
        }
        jobs.set(key, merged);
      }
    }
  }

  const byStage = new Map<number, GroupJob[]>();
  for (const { stage, ...job } of jobs.values()) {
    byStage.set(stage, [...(byStage.get(stage) ?? []), job]);
  }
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
