import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import { STALE_AFTER } from '@/esi/cache';
import { shipKillHeatColor } from '@/engine/route/killHeat';
import { neighbourSystems } from '@/engine/neighbourSystems';
import { loadSystemActivity } from '@/features/route/routeSafetyData';
import { formatNumber } from '@/lib/numberLocale';
import { useKeyedLoad, useWindowedLoad } from '@/lib/useAsyncLoad';
import { loadJumpGraph } from '@/sde/jumpGraph';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { PlaceLink } from '../EntityLink';
import { InfoSection } from './InfoSection';

export function NeighboursSection({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const read = useCallback(async () => {
    const [graph, systems] = await Promise.all([loadJumpGraph(), loadSolarSystemsById()]);
    return graph && systems ? neighbourSystems(graph, systems, systemId) : [];
  }, [systemId]);
  const neighbours = useKeyedLoad(String(systemId), read).data ?? [];
  const kills = useWindowedLoad('activity', loadSystemActivity, STALE_AFTER.default).data?.kills;
  if (neighbours.length === 0) return null;
  return (
    <InfoSection title={t('placeInfo.system.neighbours')} meta={t('placeInfo.system.lastHour')}>
      <ul>
        {neighbours.map((n) => {
          const count = kills ? (kills.get(n.id)?.shipKills ?? 0) : null;
          return (
            <li
              key={n.id}
              className="flex items-baseline justify-between gap-3 border-t border-line py-1.5 text-sm first:border-t-0"
            >
              <PlaceLink id={n.id}>{n.name}</PlaceLink>
              <span className="flex items-baseline gap-3 tabular-nums">
                <SecurityStatus security={n.security} />
                <span
                  className="w-20 text-right text-xs text-text-dim"
                  style={count ? { color: shipKillHeatColor(count) ?? undefined } : undefined}
                >
                  {count === null
                    ? '—'
                    : t('placeInfo.system.shipKillsShort', { count: formatNumber(count) })}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </InfoSection>
  );
}
