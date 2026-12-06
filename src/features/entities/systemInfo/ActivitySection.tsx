import { useTranslation } from 'react-i18next';
import { Spinner } from '@/components/ui';
import { STALE_AFTER } from '@/esi/cache';
import { shipKillHeatColor } from '@/engine/route/killHeat';
import { loadSystemActivity } from '@/features/route/routeSafetyData';
import { zkillFailureKey } from '@/lib/zkillFailureKey';
import { formatNumber } from '@/lib/numberLocale';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { HourlyBars } from './HourlyBars';
import { InfoSection } from './InfoSection';
import { StatTile } from './StatTile';
import { useSystemKills } from './useSystemKills';

const NO_DATA = '—';

export function ActivitySection({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const esi = useWindowedLoad('activity', loadSystemActivity, STALE_AFTER.default).data;
  const day = useSystemKills(systemId).data;
  const kills = esi?.kills ?? null;
  const ships = kills ? (kills.get(systemId)?.shipKills ?? 0) : null;
  const pods = kills ? (kills.get(systemId)?.podKills ?? 0) : null;
  const npc = kills ? (kills.get(systemId)?.npcKills ?? 0) : null;
  const jumps = esi?.jumps ? (esi.jumps.get(systemId) ?? 0) : null;
  const dayOf = (field: 'ships' | 'pods') =>
    day?.ok
      ? t(day.summary.capped ? 'placeInfo.system.last24hCapped' : 'placeInfo.system.last24h', {
          count: formatNumber(day.summary.lastDay[field]),
        })
      : undefined;
  const show = (value: number | null) => (value === null ? NO_DATA : formatNumber(value));
  return (
    <InfoSection title={t('placeInfo.system.activity')} meta={t('placeInfo.system.lastHour')}>
      <div className="grid grid-cols-2 gap-2">
        <StatTile
          label={t('placeInfo.system.shipsDestroyed')}
          value={show(ships)}
          sub={dayOf('ships')}
          color={ships ? (shipKillHeatColor(ships) ?? undefined) : undefined}
        />
        <StatTile
          label={t('placeInfo.system.podsDestroyed')}
          value={show(pods)}
          sub={dayOf('pods')}
          valueClassName={pods ? 'text-danger' : undefined}
        />
        <StatTile label={t('placeInfo.system.jumps')} value={show(jumps)} />
        <StatTile label={t('placeInfo.system.npcKills')} value={show(npc)} />
      </div>
      <div className="mt-3">
        <p className="mb-1.5 text-[0.6875rem] text-text-dim">{t('placeInfo.system.barsTitle')}</p>
        {day === undefined ? (
          <Spinner size="sm" label={t('placeInfo.system.loadingKills')} />
        ) : day.ok ? (
          <HourlyBars counts={day.summary.hourlyShips} />
        ) : (
          <p className="text-sm text-text-dim">
            {t(zkillFailureKey(day.reason, 'travel.kills.unavailable'))}
          </p>
        )}
      </div>
    </InfoSection>
  );
}
