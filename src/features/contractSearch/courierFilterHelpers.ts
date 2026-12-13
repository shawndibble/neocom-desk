import type { TFunction } from 'i18next';
import { boundText, summarizeFilterValues, type ActiveFilter } from '@/components/ui';
import type { CourierRouteRow } from '@/engine/contracts/courierSearch';
import { SPACE_KINDS, type SpaceKind } from '@/engine/space';
import type { OverRateFilter } from '@/features/contractSearch/overRateFilter';
import type { JumpDistances } from '@/features/route/currentSystem';
import { formatCount } from '@/lib/formatCount';
import { formatIskCompact, parseIskAmount } from '@/lib/isk';
import { endpointSystemName } from '@/features/contractSearch/courierEndpointNames';

export interface CourierUiFilter {
  routeQuery: string;
  fromSystemId: number | null;
  toSystemId: number | null;
  originRegionId: number | null;
  destinationRegionId: number | null;
  destinationSpace: readonly SpaceKind[];
  hideUncompletable: boolean;
  overRate: OverRateFilter;
  minReward: string;
  maxCollateral: string;
  maxVolume: string;
  minDays: string;
  maxPickupJumps: string;
}

export function withinPickupJumps(
  rows: readonly CourierRouteRow[],
  distances: JumpDistances,
  maxJumps: number | null
): CourierRouteRow[] {
  if (maxJumps === null || distances.jumpsStatus !== 'ready') return [...rows];
  return rows.filter((row) => {
    const count =
      row.origin.systemId === null ? undefined : distances.jumps?.get(row.origin.systemId);
    return count !== undefined && count <= maxJumps;
  });
}

export function offeredSpaceKinds(rows: readonly CourierRouteRow[]): SpaceKind[] {
  return SPACE_KINDS.filter((kind) => rows.some((row) => row.destination.space === kind));
}

export function narrowsSpace(
  selected: readonly SpaceKind[],
  offered: readonly SpaceKind[]
): boolean {
  return offered.some((kind) => !selected.includes(kind));
}

export function regionLabel(
  regionId: number | null,
  regionNames: ReadonlyMap<number, string>
): string | null {
  if (regionId === null) return null;
  return regionNames.get(regionId) ?? `#${regionId}`;
}

export interface SystemOption {
  id: number;
  name: string;
}

export function destinationSystemOptions(rows: readonly CourierRouteRow[]): SystemOption[] {
  const names = new Map<number, string>();
  for (const { destination } of rows) {
    if (destination.systemId !== null)
      names.set(destination.systemId, endpointSystemName(destination));
  }
  return [...names].map(([id, name]) => ({ id, name }));
}

export function activeCourierFilters(
  filter: CourierUiFilter,
  t: TFunction,
  {
    fromSystemName,
    toSystems,
    regionNames,
    spaceKinds,
  }: {
    fromSystemName: string | null;
    toSystems: readonly SystemOption[];
    regionNames: ReadonlyMap<number, string>;
    spaceKinds: readonly SpaceKind[];
  }
): ActiveFilter<CourierUiFilter>[] {
  const active: ActiveFilter<CourierUiFilter>[] = [];
  if (filter.fromSystemId !== null)
    active.push({
      label: t('contractSearch.fromSystemLabel'),
      value: fromSystemName ?? `#${filter.fromSystemId}`,
      clear: (value) => ({ ...value, fromSystemId: null }),
    });
  if (filter.toSystemId !== null)
    active.push({
      label: t('contractSearch.toSystemLabel'),
      value:
        toSystems.find((option) => option.id === filter.toSystemId)?.name ??
        `#${filter.toSystemId}`,
      clear: (value) => ({ ...value, toSystemId: null }),
    });
  if (filter.maxPickupJumps.trim() !== '')
    active.push({
      label: t('contractSearch.pickupRangeLabel'),
      value: boundText(filter.maxPickupJumps, formatCount),
      clear: (value) => ({ ...value, maxPickupJumps: '' }),
    });
  if (filter.originRegionId !== null)
    active.push({
      label: t('contractSearch.originRegionLabel'),
      value: regionLabel(filter.originRegionId, regionNames) ?? '',
      clear: (value) => ({ ...value, originRegionId: null }),
    });
  if (filter.destinationRegionId !== null)
    active.push({
      label: t('contractSearch.destinationRegionLabel'),
      value: regionLabel(filter.destinationRegionId, regionNames) ?? '',
      clear: (value) => ({ ...value, destinationRegionId: null }),
    });
  if (narrowsSpace(filter.destinationSpace, spaceKinds)) {
    const selected = spaceKinds.filter((kind) => filter.destinationSpace.includes(kind));
    active.push({
      label: t('contractSearch.destinationSpaceLabel'),
      value: summarizeFilterValues(
        selected.map((kind) => t(`common.spaceOption.${kind}`)),
        t
      ),
      inline: true,
      clear: (value) => ({ ...value, destinationSpace: SPACE_KINDS }),
    });
  }
  if (filter.minReward.trim() !== '')
    active.push({
      label: t('contractSearch.minRewardLabel'),
      value: boundText(filter.minReward, formatIskCompact, parseIskAmount),
      clear: (value) => ({ ...value, minReward: '' }),
    });
  if (filter.maxCollateral.trim() !== '')
    active.push({
      label: t('contractSearch.maxCollateralLabel'),
      value: boundText(filter.maxCollateral, formatIskCompact, parseIskAmount),
      clear: (value) => ({ ...value, maxCollateral: '' }),
    });
  if (filter.maxVolume.trim() !== '')
    active.push({
      label: t('contractSearch.maxVolumeLabel'),
      value: boundText(filter.maxVolume, formatCount),
      clear: (value) => ({ ...value, maxVolume: '' }),
    });
  if (filter.minDays.trim() !== '')
    active.push({
      label: t('contractSearch.minDaysLabel'),
      value: boundText(filter.minDays, formatCount),
      clear: (value) => ({ ...value, minDays: '' }),
    });
  if (filter.overRate !== 'all')
    active.push({
      label: t('contractSearch.overRateLabel'),
      value: t(`contractSearch.overRate.${filter.overRate}`),
      clear: (value) => ({ ...value, overRate: 'all' }),
    });
  if (filter.hideUncompletable)
    active.push({
      label: t('contractSearch.hideUncompletableLabel'),
      clear: (value) => ({ ...value, hideUncompletable: false }),
    });
  return active;
}
