import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useCurrentSystem, useJumpRangeFilter } from '@/features/route/currentSystem';
import { loadSystemActivity } from '@/features/route/routeSafetyData';
import { formatNumber } from '@/lib/numberLocale';
import { STALE_AFTER } from '@/esi/cache';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import type { PanelSectionProps } from './types';

export const order = 20;

const NO_DATA = '—';

function Fact({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="min-w-0 px-2 sm:first:pl-0">
      <dt className="text-[0.6875rem] text-text-dim">{caption}</dt>
      <dd className="truncate text-sm font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

export default function FactsSection({ system, layer, data, publicView }: PanelSectionProps) {
  const { t } = useTranslation();
  const current = useCurrentSystem();
  const { jumps, jumpsStatus } = useJumpRangeFilter(current, 'any');
  const activity = useWindowedLoad('activity', loadSystemActivity, STALE_AFTER.default).data;
  const away = jumpsStatus === 'ready' ? jumps?.get(system.id) : null;
  const figure =
    data.status === 'ready'
      ? (layer.figure?.(system, data.values.get(system.id))?.text ?? t('travel.starMap.panel.none'))
      : NO_DATA;
  const cells = [
    ...(publicView
      ? []
      : [
          {
            key: 'away',
            caption: t('travel.starMap.panel.jumpsFromYou'),
            value:
              away === null
                ? NO_DATA
                : away === undefined
                  ? t('travel.starMap.panel.noRoute')
                  : away === 0
                    ? t('travel.starMap.panel.here')
                    : formatNumber(away),
          },
        ]),
    ...(layer.figure && !layer.figureInPanelHeader
      ? [{ key: layer.id, caption: t(layer.labelKey), value: figure }]
      : []),
    ...[
      {
        key: 'shipKills',
        shownByLayer: 'shipKills',
        caption: t('travel.starMap.panel.shipKills'),
        value: activity?.kills
          ? formatNumber(activity.kills.get(system.id)?.shipKills ?? 0)
          : NO_DATA,
      },
      {
        key: 'jumps',
        shownByLayer: 'jumps',
        caption: t('travel.starMap.panel.jumps'),
        value: activity?.jumps ? formatNumber(activity.jumps.get(system.id) ?? 0) : NO_DATA,
      },
    ].filter((cell) => !(layer.figure && cell.shownByLayer === layer.id)),
  ];
  return (
    <dl className="grid grid-cols-2 gap-y-2 border-y border-line py-2 sm:auto-cols-fr sm:grid-flow-col sm:divide-x sm:divide-line">
      {cells.map((c) => (
        <Fact key={c.key} caption={c.caption}>
          {c.value}
        </Fact>
      ))}
    </dl>
  );
}
