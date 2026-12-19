import { MINERAL_TYPE_IDS } from './oreBuyPlan';
import type { MaterialCostLine } from './types';

export type MadeMaterialKind = 'planetary' | 'component';

export type MaterialSection = 'blueprints' | 'minerals' | 'components' | 'planetary' | 'other';

export const MATERIAL_SECTIONS: readonly MaterialSection[] = [
  'blueprints',
  'minerals',
  'components',
  'planetary',
  'other',
];

export function madeMaterialSection(
  line: Pick<MaterialCostLine, 'typeID' | 'acquisitionTier'>,
  kind: MadeMaterialKind | null
): MaterialSection {
  if (line.acquisitionTier) return 'blueprints';
  if (MINERAL_TYPE_IDS.has(line.typeID)) return 'minerals';
  if (kind === 'planetary') return 'planetary';
  return kind === 'component' ? 'components' : 'other';
}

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
    sums.bought += bought;
    sums[madeMaterialSection(line, kindOf(line.typeID))] += cost;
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
  return members
    .flatMap((member) =>
      member.buyCost !== null && member.buildCost > member.buyCost
        ? [{ ...member, loss: member.buildCost - member.buyCost }]
        : []
    )
    .sort((a, b) => b.loss - a.loss)
    .slice(0, LOSSES_SHOWN);
}
