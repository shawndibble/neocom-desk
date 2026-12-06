import { useTranslation } from 'react-i18next';
import { IskAmount } from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { formatAge } from '@/lib/age';
import { killZkillUrl, systemZkillUrl } from '@/lib/zkillboard';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { loadTypes } from '@/sde/loadSde';
import { InfoSection } from './InfoSection';
import { KillsGate } from './KillsGate';
import { useSystemKills } from './useSystemKills';

export function RecentKillsSection({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const kills = useSystemKills(systemId);
  const types = useAsyncLoad(loadTypes).data;
  const now = useNow();
  const body = (
    <KillsGate load={kills}>
      {(summary) =>
        summary.recent.length === 0 ? (
          <p className="text-sm text-text-dim">{t('placeInfo.system.noLosses')}</p>
        ) : (
          <ul>
            {summary.recent.map((row) => (
              <li
                key={row.killmailId}
                className="flex items-baseline gap-3 border-t border-line py-1.5 text-sm first:border-t-0"
              >
                <ExternalLink
                  variant="inline"
                  href={killZkillUrl(row.killmailId)}
                  className="min-w-0 flex-1 truncate"
                >
                  {(row.shipTypeId !== null && types?.[String(row.shipTypeId)]?.name) ||
                    t('placeInfo.system.unknownShip')}
                </ExternalLink>
                {row.value !== null && (
                  <span className="tabular-nums">
                    <IskAmount value={row.value} decimals={0} />
                  </span>
                )}
                <span className="w-14 shrink-0 whitespace-nowrap text-right text-xs text-text-dim">
                  {formatAge(now - row.time, t)}
                </span>
              </li>
            ))}
          </ul>
        )
      }
    </KillsGate>
  );
  return (
    <InfoSection title={t('placeInfo.system.recentKills')} meta={t('placeInfo.system.zkillSource')}>
      {body}
      <p className="mt-2 text-sm">
        <ExternalLink variant="inline" href={systemZkillUrl(systemId)}>
          {t('travel.starMap.panel.zkillboard')}
        </ExternalLink>
      </p>
    </InfoSection>
  );
}
