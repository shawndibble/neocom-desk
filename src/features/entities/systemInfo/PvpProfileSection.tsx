import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/lib/numberLocale';
import { InfoSection } from './InfoSection';
import { NO_DATA, StatTile } from './StatTile';
import { useSystemStats } from './useSystemStats';
import { ZkillGate } from './ZkillGate';

export function PvpProfileSection({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const load = useSystemStats(systemId);
  return (
    <InfoSection title={t('placeInfo.system.pvpProfile')} meta={t('placeInfo.system.zkillSource')}>
      <ZkillGate load={load}>
        {(stats) => (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <StatTile
                label={t('placeInfo.system.soloKills')}
                value={
                  stats.soloRatio === null
                    ? NO_DATA
                    : `${formatNumber(Math.round(stats.soloRatio))}%`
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
            {stats.week && (
              <p className="text-xs text-text-dim">
                {t('placeInfo.system.weekSummary', {
                  kills: formatNumber(stats.week.kills),
                  pilots: formatNumber(stats.week.pilots),
                  corporations: formatNumber(stats.week.corporations),
                  alliances: formatNumber(stats.week.alliances),
                })}
              </p>
            )}
          </div>
        )}
      </ZkillGate>
    </InfoSection>
  );
}
