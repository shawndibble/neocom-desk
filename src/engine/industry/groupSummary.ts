import { MINERAL_TYPE_IDS } from './oreBuyPlan';
import type { MaterialCostLine } from './types';

export type MadeMaterialKind = 'planetary' | 'component';

export interface GroupCostBreakdown {
  blueprints: number;
  minerals: number;
  components: number;
  planetary: number;
  other: number;
  bought: number;
  partJobs: number;
}

export function groupCostBreakdown(
  lines: readonly MaterialCostLine[],
  kindOf: (typeID: number) => MadeMaterialKind | null,
  materialCost: number,
  boughtCosts: ReadonlyMap<number, number> = new Map()
): GroupCostBreakdown {
  const sums = { blueprints: 0, minerals: 0, components: 0, planetary: 0, other: 0, bought: 0 };
  for (const line of lines) {
    const bought = Math.min(line.lineCost, boughtCosts.get(line.typeID) ?? 0);
    const cost = line.lineCost - bought;
    const kind = kindOf(line.typeID);
    sums.bought += bought;
    if (line.acquisitionTier) sums.blueprints += cost;
    else if (MINERAL_TYPE_IDS.has(line.typeID)) sums.minerals += cost;
    else if (kind === 'planetary') sums.planetary += cost;
    else if (kind === 'component') sums.components += cost;
    else sums.other += cost;
  }
  const listed = Object.values(sums).reduce((sum, value) => sum + value, 0);
  return { ...sums, partJobs: materialCost - listed };
}

export interface MemberPrices {
  planId: string;
  buildCost: number;
  buyCost: number | null;
}

const LOSSES_SHOWN = 3;

export function biggestLosses<T extends MemberPrices>(members: readonly T[]) {
  const losses = members
    .flatMap((member) =>
      member.buyCost !== null && member.buildCost > member.buyCost
        ? [{ ...member, loss: member.buildCost - member.buyCost }]
        : []
    )
    .sort((a, b) => b.loss - a.loss)
    .slice(0, LOSSES_SHOWN);
  const totalBuild = members.reduce((sum, m) => sum + m.buildCost, 0);
  const top = losses[0];
  return { losses, topShare: top && totalBuild > 0 ? top.buildCost / totalBuild : null };
}
