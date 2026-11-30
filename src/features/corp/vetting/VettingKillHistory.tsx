import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Eyebrow, Panel, ValueList, ValueRow, textActionClassName } from '@/components/ui';
import { VETTING_KILLS_PER_SIDE, type VettingKillSummary } from '@/engine/vetting';
import { formatCompactNumber } from '@/lib/compactNumber';
import { formatList } from '@/lib/listFormat';
import { useTimeZone } from '@/lib/timeFormat';
import { formatDateOnly } from '@/lib/timestamp';
import { useKillNames } from './useKillNames';
import { dataPath } from './vettingTabs';

export function VettingKillHistory({
  summary,
  characters,
  tab,
  reviewId,
}: {
  summary: VettingKillSummary;
  characters: number;
  tab: 'open' | 'decided';
  reviewId: string;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const { typeNames, systemNames } = useKillNames(
    summary.ships.map((ship) => ship.shipTypeId),
    summary.systems.length > 0
  );
  const isk = (value: number) => t('vetting.report.isk', { amount: formatCompactNumber(value) });
  const empty = summary.kills + summary.losses === 0;
  const solo = summary.kills === 0 ? 0 : Math.round((summary.soloKills / summary.kills) * 100);
  return (
    <Panel
      title={t('vetting.kills.title')}
      metaOwnRow
      meta={t('vetting.kills.subtitle', { count: characters })}
      padded={false}
    >
      {empty ? (
        <div className="space-y-1 p-3 text-sm">
          <p className="font-semibold">{t('vetting.kills.cleanTitle')}</p>
          <p>{t('vetting.kills.cleanHint')}</p>
        </div>
      ) : (
        <div className="grid gap-x-6 gap-y-4 p-3 md:grid-cols-2">
          <ValueList>
            <ValueRow
              label={t('vetting.kills.killsLabel')}
              value={String(summary.kills)}
              note={isk(summary.iskDestroyed)}
            />
            <ValueRow
              label={t('vetting.kills.lossesLabel')}
              value={String(summary.losses)}
              note={isk(summary.iskLost)}
            />
            <ValueRow
              label={t('vetting.kills.soloLabel')}
              value={t('vetting.kills.soloValue', { percent: solo })}
              note={t('vetting.kills.soloNote')}
            />
            {summary.lastAt !== null && (
              <ValueRow
                label={t('vetting.kills.lastLabel')}
                value={formatDateOnly(new Date(summary.lastAt), timeZone)}
              />
            )}
          </ValueList>
          <div className="space-y-3 text-sm">
            <div className="space-y-1">
              <Eyebrow>{t('vetting.kills.mostFlown')}</Eyebrow>
              <p>
                {formatList(
                  summary.ships.map((ship) =>
                    t('vetting.kills.topEntry', {
                      name: typeNames.get(ship.shipTypeId) ?? ship.shipTypeId,
                      count: ship.count,
                    })
                  )
                )}
              </p>
            </div>
            <div className="space-y-1">
              <Eyebrow>{t('vetting.kills.mostActive')}</Eyebrow>
              <p>
                {formatList(
                  summary.systems.map((system) =>
                    t('vetting.kills.topEntry', {
                      name: systemNames.get(system.systemId) ?? system.systemId,
                      count: system.count,
                    })
                  )
                )}
              </p>
            </div>
          </div>
        </div>
      )}
      <div className="space-y-1 border-t border-line p-3 text-sm">
        {!empty && (
          <Link to={dataPath(tab, reviewId, 'kills')} className={textActionClassName()}>
            {t('vetting.kills.openAll')}
          </Link>
        )}
        {summary.capped && (
          <p className="text-xs text-text-dim">
            {t('vetting.kills.capped', { count: VETTING_KILLS_PER_SIDE })}
          </p>
        )}
      </div>
    </Panel>
  );
}
