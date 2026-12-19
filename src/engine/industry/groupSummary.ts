import { MINERAL_TYPE_IDS } from './oreBuyPlan';
import type { MaterialCostLine } from './types';

export type MadeMaterialKind = 'planetary' | 'component';

export interface GroupCostBreakdown {
  blueprints: number;
  minerals: number;
  components: number;
  planetary: number;
  other: number;
}

export function groupCostBreakdown(
  lines: readonly MaterialCostLine[],
  kindOf: (typeID: number) => MadeMaterialKind | null,
  materialCost: number
): GroupCostBreakdown {
  const sums = { blueprints: 0, minerals: 0, components: 0, planetary: 0 };
  for (const line of lines) {
    const kind = kindOf(line.typeID);
    if (line.acquisitionTier) sums.blueprints += line.lineCost;
    else if (MINERAL_TYPE_IDS.has(line.typeID)) sums.minerals += line.lineCost;
    else if (kind === 'planetary') sums.planetary += line.lineCost;
    else if (kind === 'component') sums.components += line.lineCost;
  }
  const explained = sums.blueprints + sums.minerals + sums.components + sums.planetary;
  return { ...sums, other: Math.max(0, materialCost - explained) };
}

export interface MemberPrices {
  planId: string;
  buildCost: number;
  buyCost: number | null;
}

const LOSSES_SHOWN = 3;

export function biggestLosses(members: readonly MemberPrices[]) {
  const losses = members
    .flatMap(({ planId, buildCost, buyCost }) =>
      buyCost !== null && buildCost > buyCost ? [{ planId, loss: buildCost - buyCost }] : []
    )
    .sort((a, b) => b.loss - a.loss)
    .slice(0, LOSSES_SHOWN);
  const totalBuild = members.reduce((sum, m) => sum + m.buildCost, 0);
  const top = members.find((m) => m.planId === losses[0]?.planId);
  return { losses, topShare: top && totalBuild > 0 ? top.buildCost / totalBuild : null };
}
