import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui';
import { wormholeSizeForShipGroup } from '@/engine/route/hullWormholeSize';
import type { WormholeShipSize } from '@/engine/route/theraConnections';
import { useRouteShipMass, useRouteShipTypeId } from '@/features/route/routeShip';

const NO_SHIP = 'none';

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
      <Select
        value={shipTypeId === null ? NO_SHIP : String(shipTypeId)}
        onValueChange={(value) => {
          const hull =
            value === NO_SHIP ? undefined : hulls.find((h) => String(h.typeId) === value);
          void useRouteShipTypeId.getState().setValue(hull?.typeId ?? null);
          const size = hull && wormholeSizeForShipGroup(hull.groupId);
          if (hull && size) onHullSize(size, hull.name);
        }}
      >
        <SelectTrigger size="sm" aria-label={t('travel.holes.ship')}>
          <SelectValue placeholder={t('travel.holes.shipPlaceholder')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_SHIP}>{t('travel.holes.shipNone')}</SelectItem>
          {hulls.map((hull) => (
            <SelectItem key={hull.typeId} value={String(hull.typeId)}>
              {hull.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-text-dim">{hint}</p>
    </div>
  );
}
