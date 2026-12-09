import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Spinner, plainTextActionClassName } from '@/components/ui';
import type { KillTags, RecentKillLocation } from '@/engine/route/recentKills';
import { formatDuration } from '@/lib/duration';
import { zkillFailureKey } from '@/lib/zkillFailureKey';
import { KillLocationModal } from './KillLocationModal';
import type { RouteKillsCell } from './useRouteKills';
import { KILLS_DAY_SECONDS } from '@/lib/zkillboard';

const BADGE = 'rounded-xs px-1.5 text-[0.6875rem]';

function Tags({ tags }: { tags: KillTags }) {
  const { t } = useTranslation();
  const labels = [
    tags.bubble ? t('travel.kills.bubbles') : null,
    tags.smartbomb ? t('travel.kills.smartbombs') : null,
  ].filter((label): label is string => label !== null);
  if (labels.length === 0) return null;
  return (
    <>
      {labels.map((label) => (
        <span key={label} className={`${BADGE} bg-warning/10 text-warning`}>
          {label}
        </span>
      ))}
    </>
  );
}

function LocationLine({
  location,
  systemId,
  systemName,
}: {
  location: RecentKillLocation;
  systemId: number;
  systemName: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const text =
    location.name === null
      ? t('travel.kills.elsewhere', {
          count: location.count,
          time: formatDuration(location.minutesSinceLast * 60),
        })
      : t('travel.kills.at', {
          count: location.count,
          location: location.name,
          time: formatDuration(location.minutesSinceLast * 60),
        });
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={plainTextActionClassName(
          location.onPath ? 'text-left font-semibold' : 'text-left'
        )}
      >
        {text}
      </button>
      {location.onPath && (
        <span className={`${BADGE} bg-panel-2 text-text`}>{t('travel.kills.onPath')}</span>
      )}
      <Tags tags={location} />
      {open && (
        <KillLocationModal
          open
          onClose={() => setOpen(false)}
          title={`${location.name ?? t('travel.kills.modal.elsewhere')} · ${systemName}`}
          zkillSystemId={systemId}
          locations={[location]}
          hulls={location.hulls}
        />
      )}
    </span>
  );
}

export function RecentKillsCell({
  systemId,
  systemName,
  cell,
}: {
  systemId: number;
  systemName: string;
  cell: RouteKillsCell;
}) {
  const { t } = useTranslation();
  const [systemOpen, setSystemOpen] = useState(false);
  if (cell.status === 'loading') return <Spinner size="sm" label={t('travel.kills.loading')} />;
  if (cell.status === 'unavailable') {
    return (
      <span className="text-text-dim">
        {t(zkillFailureKey(cell.reason, 'travel.kills.unavailable'))}
      </span>
    );
  }
  const { summary } = cell;
  return (
    <span className="space-x-3 text-left" data-dense-omit={summary.count === 0 ? '' : undefined}>
      {summary.count > 0 ? (
        <button
          type="button"
          onClick={() => setSystemOpen(true)}
          className={plainTextActionClassName('whitespace-nowrap')}
        >
          {t('travel.kills.count', { count: summary.count })}
        </button>
      ) : (
        <span>{t('travel.kills.count', { count: summary.count })}</span>
      )}
      {summary.locations
        .filter((location) => location.onPath)
        .map((location) => (
          <LocationLine
            key={location.key}
            location={location}
            systemId={systemId}
            systemName={systemName}
          />
        ))}
      {systemOpen && (
        <KillLocationModal
          open
          onClose={() => setSystemOpen(false)}
          title={t(
            cell.pastSeconds === KILLS_DAY_SECONDS
              ? 'travel.kills.modal.systemDay'
              : 'travel.kills.modal.system',
            { system: systemName }
          )}
          zkillSystemId={systemId}
          locations={summary.locations}
          hulls={summary.hulls}
        />
      )}
    </span>
  );
}

export function RecentKillsDetail({
  cell,
  systemId,
  systemName,
}: {
  cell: RouteKillsCell;
  systemId: number;
  systemName: string;
}) {
  const { t } = useTranslation();
  if (cell.status !== 'ready') return null;
  const elsewhere = cell.summary.locations.filter((location) => !location.onPath);
  if (elsewhere.length === 0)
    return (
      <p className="text-text-dim">
        {t(
          cell.pastSeconds === KILLS_DAY_SECONDS
            ? 'travel.kills.noneElsewhereDay'
            : 'travel.kills.noneElsewhere'
        )}
      </p>
    );
  return (
    <ul className="space-y-0.5">
      {elsewhere.map((location) => (
        <li key={location.key}>
          <LocationLine location={location} systemId={systemId} systemName={systemName} />
        </li>
      ))}
    </ul>
  );
}
