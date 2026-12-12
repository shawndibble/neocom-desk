import type { MarketGroupNode, MarketTypeEntry } from '@/sde/marketTypes';
import { loadMarketGroups, loadMarketTypes } from '@/sde/loadMarketSde';
import { loadGroupCategories, loadTypes } from '@/sde/loadSde';
import {
  runHaulingScan,
  type HaulMode,
  type HaulingProgress,
  type HaulingScan,
} from './haulingData';
import type { HaulingEnd } from './haulingHubs';
import { loadHiddenHaulingItems } from './haulingHidden';

export interface HaulingScanTarget {
  from: HaulingEnd;
  to: HaulingEnd;
  mode: HaulMode;
  scope: number | string;
  maxUnitPrice?: number | null;
  typeIds: (
    groups: readonly MarketGroupNode[],
    marketTypes: readonly MarketTypeEntry[]
  ) => number[];
}

export async function scanHaulingLane(
  target: HaulingScanTarget,
  signal: AbortSignal,
  onProgress: (progress: HaulingProgress) => void
): Promise<HaulingScan> {
  const [groups, marketTypes, types, groupCategories, hiddenItems] = await Promise.all([
    loadMarketGroups(),
    loadMarketTypes(),
    loadTypes(),
    loadGroupCategories().catch(() => ({})),
    loadHiddenHaulingItems(),
  ]);
  const hidden = new Set(hiddenItems.map((item) => item.typeId));
  return runHaulingScan({
    from: target.from,
    to: target.to,
    typeIds: target.typeIds(groups, marketTypes).filter((id) => !hidden.has(id)),
    scope: target.scope,
    mode: target.mode,
    maxUnitPrice: target.maxUnitPrice,
    types,
    groupCategories,
    signal,
    onProgress,
  });
}
