import type { TFunction } from 'i18next';
import { boundText, summarizeFilterValues, type ActiveFilter } from '@/components/ui';
import type { CourierRouteRow } from '@/engine/contracts/courierSearch';
import type { JumpRange } from '@/engine/route/jumpRange';
import { SPACE_KINDS, type SpaceKind } from '@/engine/space';
import {
  DEFAULT_COURIER_FILTER,
  type StoredCourierFilter,
} from '@/features/contractSearch/courierFilterPref';
import type { JumpDistances } from '@/features/route/currentSystem';
import { formatCount } from '@/lib/formatCount';
import { formatIskCompact, parseIskAmount } from '@/lib/isk';

export interface CourierUiFilter extends StoredCourierFilter {
  routeQuery: string;
  originRegionId: number | null;
  destinationRegionId: number | null;
}

export const DEFAULT_COURIER_UI_FILTER: CourierUiFilter = {
  ...DEFAULT_COURIER_FILTER,
  routeQuery: '',
  originRegionId: null,
  destinationRegionId: null,
};

export function withinJumps(
  rows: readonly CourierRouteRow[],
  end: 'origin' | 'destination',
  distances: JumpDistances,
  maxJumps: number | null
): CourierRouteRow[] {
  if (maxJumps === null || distances.jumpsStatus !== 'ready') return [...rows];
  return rows.filter((row) => {
    const { systemId } = row[end];
    const count = systemId === null ? undefined : distances.jumps?.get(systemId);
    return count !== undefined && count <= maxJumps;
  });
}

export function withinDelivery(
  rows: readonly CourierRouteRow[],
  toSystemId: number | null,
  maxJumps: number | null,
  distances: JumpDistances
): CourierRouteRow[] {
  if (toSystemId === null) return [...rows];
  if (maxJumps !== null && maxJumps > 0 && distances.jumpsStatus === 'ready')
    return withinJumps(rows, 'destination', distances, maxJumps);
  return rows.filter((row) => row.destination.systemId === toSystemId);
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

export function activeCourierFilters(
  filter: CourierUiFilter,
  t: TFunction,
  {
    fromSystemName,
    toSystemName,
    regionNames,
    spaceKinds,
  }: {
    fromSystemName: string | null;
    toSystemName: string | null;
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
  const rangeText = (range: JumpRange) =>
    range === 'system' ? t('contractSearch.thisSystemOnly') : t(`jumpRange.option.${range}`);
  if (filter.maxPickupJumps !== 'any')
    active.push({
      label: t('contractSearch.pickupRangeLabel'),
      value: rangeText(filter.maxPickupJumps),
      clear: (value) => ({ ...value, maxPickupJumps: 'any' }),
    });
  if (filter.toSystemId !== null)
    active.push({
      label: t('contractSearch.toSystemLabel'),
      value: toSystemName ?? `#${filter.toSystemId}`,
      clear: (value) => ({ ...value, toSystemId: null, maxDeliveryJumps: 'system' }),
    });
  if (filter.toSystemId !== null && filter.maxDeliveryJumps !== 'system')
    active.push({
      label: t('contractSearch.deliveryRangeLabel'),
      value: rangeText(filter.maxDeliveryJumps),
      clear: (value) => ({ ...value, maxDeliveryJumps: 'system' }),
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
