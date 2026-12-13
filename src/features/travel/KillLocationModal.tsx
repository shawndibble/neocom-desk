import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, TypeIcon } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { formatDuration } from '@/lib/duration';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { Pill } from '@/components/ui/Pill';
import {
  groupVictimKills,
  type HullKillCount,
  minutesBefore,
  type RecentKillLocation,
  type RecentKillView,
} from '@/engine/route/recentKills';
import { resolveNames } from '@/features/character/names';
import { loadGroupNames } from '@/features/market/groupNames';
import { NO_NAMES } from '@/lib/emptyCollections';
import { idSetKey } from '@/lib/idSetKey';
import { formatIskCompact } from '@/lib/isk';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useIsPhone } from '@/lib/useIsPhone';
import { systemZkillUrl } from '@/lib/zkillboard';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { useTypeLabel, type TypeLabel } from './useTypeLabel';

const HULL_CHIPS = 4;

function victimIds(kills: readonly RecentKillView[]): number[] {
  return kills.flatMap((kill) =>
    [kill.victim?.characterId, kill.victim?.corporationId, kill.victim?.allianceId].filter(
      (id): id is number => id != null
    )
  );
}

function Org({
  corporationId,
  allianceId,
  names,
}: {
  corporationId: number | null | undefined;
  allianceId: number | null | undefined;
  names: ReadonlyMap<number, string>;
}) {
  const parts = [corporationId, allianceId].flatMap((id) => {
    const name = id == null ? undefined : names.get(id);
    return name === undefined ? [] : [name];
  });
  return parts.length === 0 ? null : <>{parts.join(' · ')}</>;
}

function Tags({ kill }: { kill: RecentKillView }) {
  const { t } = useTranslation();
  return (
    <>
      {kill.bubble && <Pill tone="warning">{t('travel.kills.bubbles')}</Pill>}
      {kill.smartbomb && <Pill tone="warning">{t('travel.kills.smartbombs')}</Pill>}
    </>
  );
}

function useKillFacts(kill: RecentKillView, now: number): string {
  const { t } = useTranslation();
  const time = formatDuration(minutesBefore(now, kill.time) * 60);
  return `${t('travel.kills.modal.minutesAgo', { time })} · ${t('travel.kills.modal.attackers', {
    count: kill.attackers.length,
  })}`;
}

const killButtonClassName = cx(
  'flex w-full flex-wrap gap-x-3 gap-y-1 pr-3 text-left',
  rowInteractiveClassName,
  focusRingInsetClassName
);

function PodRow({
  kill,
  typeLabel,
  now,
}: {
  kill: RecentKillView;
  typeLabel: TypeLabel;
  now: number;
}) {
  const facts = useKillFacts(kill, now);
  const shipTypeId = kill.victim?.shipTypeId;
  return (
    <button
      type="button"
      onClick={() => openKillmail(kill.killmailId, kill)}
      className={cx(killButtonClassName, 'min-h-9 items-center py-1 pl-15 text-xs md:min-h-0')}
    >
      {shipTypeId != null && (
        <TypeIcon typeId={shipTypeId} size={32} className="size-5 rounded-xs" />
      )}
      {shipTypeId != null && <span className="text-accent">{typeLabel(shipTypeId)}</span>}
      <span className="ml-auto text-right tabular-nums text-text-dim">
        {kill.value != null && (
          <span className="text-text">{formatIskCompact(kill.value)} ISK · </span>
        )}
        {facts}
      </span>
    </button>
  );
}

function KillRow({
  group,
  names,
  typeLabel,
  now,
}: {
  group: readonly [RecentKillView, ...RecentKillView[]];
  names: ReadonlyMap<number, string>;
  typeLabel: TypeLabel;
  now: number;
}) {
  const [first, ...pods] = group;
  const facts = useKillFacts(first, now);
  const shipTypeId = first.victim?.shipTypeId ?? null;
  const pilot = first.victim?.characterId == null ? undefined : names.get(first.victim.characterId);
  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        onClick={() => openKillmail(first.killmailId)}
        className={cx(killButtonClassName, 'items-start py-2 pl-3')}
      >
        {shipTypeId !== null ? (
          <TypeIcon typeId={shipTypeId} size={64} className="mt-0.5 size-9 shrink-0 rounded-xs" />
        ) : (
          <span className="size-9 shrink-0" aria-hidden />
        )}
        <span className="min-w-0 flex-1">
          {pilot !== undefined && <span className="block font-semibold text-accent">{pilot}</span>}
          {shipTypeId !== null && (
            <span
              className={
                pilot === undefined ? 'block font-semibold text-accent' : 'block text-text-dim'
              }
            >
              {typeLabel(shipTypeId)}
            </span>
          )}
        </span>
        <span className="shrink-0 text-right text-xs tabular-nums text-text-dim">
          {first.value != null && (
            <span className="block font-medium text-text">{formatIskCompact(first.value)} ISK</span>
          )}
          {facts}
        </span>
        <span className="flex basis-full flex-wrap items-center gap-x-2 gap-y-1 pl-12 empty:hidden">
          <span className="text-xs text-text-dim empty:hidden">
            <Org
              corporationId={first.victim?.corporationId}
              allianceId={first.victim?.allianceId}
              names={names}
            />
          </span>
          <Tags
            kill={{
              ...first,
              bubble: group.some((kill) => kill.bubble),
              smartbomb: group.some((kill) => kill.smartbomb),
            }}
          />
        </span>
      </button>
      {pods.map((pod) => (
        <PodRow key={pod.killmailId} kill={pod} typeLabel={typeLabel} now={now} />
      ))}
    </li>
  );
}

export interface KillLocationModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  zkillSystemId?: number;
  locations: readonly RecentKillLocation[];
  hulls: readonly HullKillCount[];
}

export function KillLocationModal({
  open,
  onClose,
  title,
  zkillSystemId,
  locations: openLocations,
  hulls,
}: KillLocationModalProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const typeLabel = useTypeLabel();
  const [now] = useState(() => Date.now());
  const [locations] = useState(openLocations);
  const ordered = useMemo(
    () => [...locations].sort((a, b) => Number(b.onPath) - Number(a.onPath)),
    [locations]
  );
  const allKills = useMemo(() => ordered.flatMap((location) => location.kills), [ordered]);
  const namesKey = idSetKey(victimIds(allKills));
  const loadNames = useCallback(() => resolveNames(namesKey.split(',').map(Number)), [namesKey]);
  const names: ReadonlyMap<number, string> =
    useKeyedLoad(open && namesKey !== '' ? namesKey : null, loadNames).data ?? NO_NAMES;
  const groupKey = idSetKey(hulls.map((hull) => hull.groupId));
  const loadGroups = useCallback(() => loadGroupNames(groupKey.split(',').map(Number)), [groupKey]);
  const groupNames: ReadonlyMap<number, string> =
    useKeyedLoad(open && groupKey !== '' ? groupKey : null, loadGroups).data ?? NO_NAMES;

  const total = t('travel.kills.modal.summary', { count: allKills.length });
  const chips = [
    ordered.length > 1
      ? t('travel.kills.modal.summaryPlaces', { kills: total, places: ordered.length })
      : total,
    allKills.length > 0
      ? t('travel.kills.modal.lastKill', {
          time: formatDuration(
            minutesBefore(now, Math.max(...allKills.map((kill) => kill.time))) * 60
          ),
        })
      : null,
    allKills.some((kill) => kill.bubble) ? t('travel.kills.bubbles') : null,
    allKills.some((kill) => kill.smartbomb) ? t('travel.kills.smartbombs') : null,
    ...hulls.slice(0, HULL_CHIPS).flatMap((hull) => {
      const hullName = groupNames.get(hull.groupId);
      return hullName === undefined
        ? []
        : [
            t('travel.kills.modal.hullOn', {
              hull: hullName,
              count: hull.kills,
              total: allKills.length,
            }),
          ];
    }),
  ].filter((chip): chip is string => chip !== null);

  return (
    <Modal open={open} onClose={onClose} placement={phone ? 'sheet-full' : 'wide'} title={title}>
      <div className="text-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-3 py-2 text-xs text-text-dim">
          {chips.map((chip, index) => (
            <span key={index}>{chip}</span>
          ))}
          {zkillSystemId !== undefined && (
            <ExternalLink href={systemZkillUrl(zkillSystemId)} className="ml-auto">
              {t('travel.kills.modal.systemOnZkill')}
            </ExternalLink>
          )}
        </div>
        {ordered.map((location) => (
          <section key={location.key}>
            {ordered.length > 1 && (
              <h3 className="sticky top-0 z-10 flex items-center gap-2 border-y border-line bg-panel px-3 py-1.5 text-xs font-semibold uppercase tracking-widest text-text-dim">
                {location.name ?? t('travel.kills.modal.elsewhere')}
                {location.onPath && <Pill tone="accent">{t('travel.kills.onPath')}</Pill>}
                <span className="ml-auto shrink-0 whitespace-nowrap font-normal normal-case tracking-normal">
                  {t('travel.kills.modal.summary', { count: location.count })}
                </span>
              </h3>
            )}
            <ul>
              {groupVictimKills(location.kills).map((group) => (
                <KillRow
                  key={group[0].killmailId}
                  group={group}
                  names={names}
                  typeLabel={typeLabel ?? ((id) => `#${id}`)}
                  now={now}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}
