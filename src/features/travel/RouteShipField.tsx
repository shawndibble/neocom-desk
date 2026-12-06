import { useTranslation } from 'react-i18next';
import { SearchSelect } from '@/components/ui';
import { wormholeSizeForShipGroup } from '@/engine/route/hullWormholeSize';
import type { WormholeShipSize } from '@/engine/route/theraConnections';
import { useRouteShipMass, useRouteShipTypeId } from '@/features/route/routeShip';

export function RouteShipField({
  hint,
  onHullSize,
}: {
  hint: string;
  onHullSize: (size: WormholeShipSize, hull: string) => void;
}) {
  const { t } = useTranslation();
  const { hulls } = useRouteShipMass();
  const shipTypeId = useRouteShipTypeId((state) => state.value);
  return (
    <div className="space-y-1.5">
      <p className="font-semibold">{t('travel.holes.ship')}</p>
      <SearchSelect
        options={hulls.map((hull) => ({ id: hull.typeId, name: hull.name }))}
        value={shipTypeId}
        onChange={(typeId) => {
          const hull = typeId === null ? undefined : hulls.find((h) => h.typeId === typeId);
          void useRouteShipTypeId.getState().setValue(hull?.typeId ?? null);
          const size = hull && wormholeSizeForShipGroup(hull.groupId);
          if (hull && size) onHullSize(size, hull.name);
        }}
        allLabel={t('travel.holes.shipNone')}
        searchPlaceholder={t('travel.holes.shipSearch')}
        noResultsLabel={t('travel.holes.shipNoMatches')}
        aria-label={t('travel.holes.ship')}
        size="sm"
        className="w-full"
      />
      <p className="text-text-dim">{hint}</p>
    </div>
  );
}
