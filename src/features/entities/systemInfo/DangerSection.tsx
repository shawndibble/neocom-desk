import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/lib/numberLocale';
import { InfoSection } from './InfoSection';
import { NO_DATA, StatTile } from './StatTile';
import { useSystemStats } from './useSystemStats';
import { ZkillGate } from './ZkillGate';

export function DangerSection({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const load = useSystemStats(systemId);
  return (
    <InfoSection title={t('placeInfo.system.danger')} meta={t('placeInfo.system.zkillSource')}>
      <ZkillGate load={load}>
        {(stats) => (
          <div className="grid grid-cols-2 gap-2">
            <StatTile
              label={t('placeInfo.system.killsWeek')}
              value={stats.week ? formatNumber(stats.week.kills) : NO_DATA}
              sub={
                stats.week
                  ? t('placeInfo.system.shipsLost', { count: stats.week.ships })
                  : undefined
              }
            />
            <StatTile
              label={t('placeInfo.system.pilotsWeek')}
              value={stats.week ? formatNumber(stats.week.pilots) : NO_DATA}
              sub={
                stats.week
                  ? t('placeInfo.system.corpsAndAlliances', {
                      corporations: formatNumber(stats.week.corporations),
                      alliances: formatNumber(stats.week.alliances),
                    })
                  : undefined
              }
            />
            <StatTile
              label={t('placeInfo.system.soloKills')}
              value={
                stats.soloRatio === null ? NO_DATA : `${formatNumber(Math.round(stats.soloRatio))}%`
              }
              sub={t('placeInfo.system.allTime')}
            />
            <StatTile
              label={t('placeInfo.system.averageGang')}
              value={
                stats.avgGangSize === null
                  ? NO_DATA
                  : formatNumber(Math.round(stats.avgGangSize * 10) / 10)
              }
              sub={t('placeInfo.system.allTime')}
            />
          </div>
        )}
      </ZkillGate>
    </InfoSection>
  );
}
