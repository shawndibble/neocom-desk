import { useTranslation } from 'react-i18next';
import { sum } from '@/engine/math';
import { STALE_AFTER } from '@/esi/cache';
import { shipKillHeatColor } from '@/engine/route/killHeat';
import { loadSystemActivity } from '@/features/route/routeSafetyData';
import { formatNumber } from '@/lib/numberLocale';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { BarChart } from './BarChart';
import { InfoSection } from './InfoSection';
import { LastHourMeta } from './LastHourMeta';
import { ZkillGate } from './ZkillGate';
import { NO_DATA, StatTile } from './StatTile';
import { useSystemKills } from './useSystemKills';

export function ActivitySection({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const esi = useWindowedLoad('activity', loadSystemActivity, STALE_AFTER.default).data;
  const dayLoad = useSystemKills(systemId);
  const day = dayLoad.data;
  const row = esi?.kills?.get(systemId);
  const counted = (value: number | undefined) => (esi?.kills ? (value ?? 0) : null);
  const ships = counted(row?.shipKills);
  const pods = counted(row?.podKills);
  const npc = counted(row?.npcKills);
  const jumps = esi?.jumps ? (esi.jumps.get(systemId) ?? 0) : null;
  const dayOf = (field: 'ships' | 'pods') =>
    day?.ok
      ? t(day.value.capped ? 'placeInfo.system.last24hCapped' : 'placeInfo.system.last24h', {
          count: formatNumber(day.value.lastDay[field]),
        })
      : undefined;
  const show = (value: number | null) => (value === null ? NO_DATA : formatNumber(value));
  return (
    <InfoSection
      title={t('placeInfo.system.activity')}
      meta={<LastHourMeta fetchedAt={esi?.fetchedAt} />}
    >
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
        <ZkillGate load={dayLoad}>
          {(summary) => (
            <>
              <BarChart
                counts={summary.hourlyShips}
                label={t('placeInfo.system.barsLabel', { count: sum(summary.hourlyShips) })}
                startLabel={t('placeInfo.system.barsStart')}
                endLabel={t('placeInfo.system.barsEnd')}
              />
              {summary.capped && (
                <p className="mt-1 text-xs text-text-dim">{t('placeInfo.system.barsCapped')}</p>
              )}
            </>
          )}
        </ZkillGate>
      </div>
    </InfoSection>
  );
}
