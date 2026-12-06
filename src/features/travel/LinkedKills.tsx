import { Fragment, useState, type ReactElement } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { plainTextActionClassName } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import type { LinkedKillGroup } from '@/engine/route/linkedKills';
import {
  hullClassKillCounts,
  minutesBefore,
  summarizeRecentKills,
  type RecentKill,
  type RecentKillLocation,
} from '@/engine/route/recentKills';
import { securityBand } from '@/engine/securityStatus';
import { useSolarSystemIndex } from '@/features/route/useSolarSystems';
import { MINUTE_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import type { SolarSystemEntry } from '@/sde/marketTypes';
import { KillLocationModal } from './KillLocationModal';
import { loadTypeGroups } from './routeKillsData';
import { useLinkedKills } from './useLinkedKills';
import { useTypeLabel } from './useTypeLabel';

const MAX_GROUPS = 3;
const MAX_SHIPS = 3;

type Systems = ReadonlyMap<number, SolarSystemEntry> | null;

function systemName(systems: Systems, systemId: number): string {
  return systems?.get(systemId)?.name ?? String(systemId);
}

function pilotsText(t: Translate, group: LinkedKillGroup): string {
  return t('travel.linkedKills.pilots', { count: group.pilots });
}

function lineValues(t: Translate, group: LinkedKillGroup, systems: Systems, now: number) {
  return {
    pilots: pilotsText(t, group),
    kills: t('travel.linkedKills.kills', { count: group.kills.length }),
    systems: group.systems,
    minutes: t('travel.linkedKills.minutes', {
      count: Math.max(1, Math.ceil((now - group.firstTime) / MINUTE_MS)),
    }),
    system: systemName(systems, group.lastSystemId),
    distance:
      group.lastJumps === 0
        ? t('travel.linkedKills.onRoute')
        : t('travel.linkedKills.jumps', { count: group.lastJumps }),
    ago: t('travel.linkedKills.ago', { count: minutesBefore(now, group.lastTime) }),
  };
}

function LinkedLine({
  group,
  systems,
  now,
  kills,
}: {
  group: LinkedKillGroup;
  systems: Systems;
  now: number;
  kills: ReactElement;
}) {
  const { t } = useTranslation();
  return (
    <Trans
      i18nKey="travel.linkedKills.line"
      values={lineValues(t, group, systems, now)}
      components={{ kills }}
    />
  );
}

function groupLocations(
  group: LinkedKillGroup,
  systems: Systems,
  groupOf: (typeId: number) => number | undefined,
  routeIds: ReadonlySet<number>,
  now: number
): RecentKillLocation[] {
  const bySystem = new Map<number, RecentKill[]>();
  for (const kill of group.kills)
    bySystem.set(kill.systemId, [...(bySystem.get(kill.systemId) ?? []), kill]);
  return [...bySystem].flatMap(([systemId, kills]) => {
    const security = systems?.get(systemId)?.security;
    const [location] = summarizeRecentKills(kills, {
      groupOf,
      band: security === undefined ? null : securityBand(security),
      locations: new Map(),
      pathNeighbours: new Set(),
      now,
    }).locations;
    return location
      ? [
          {
            ...location,
            key: String(systemId),
            name: systemName(systems, systemId),
            onPath: routeIds.has(systemId),
          },
        ]
      : [];
  });
}

const NO_GROUP = () => undefined;

function RouteLine({
  group,
  systems,
  routeIds,
  now,
}: {
  group: LinkedKillGroup;
  systems: Systems;
  routeIds: ReadonlySet<number>;
  now: number;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const groupOf = useAsyncLoad(loadTypeGroups).data ?? NO_GROUP;
  const typeLabel = useTypeLabel();
  const ships = typeLabel
    ? group.ships.slice(0, MAX_SHIPS).map((ship) => typeLabel(ship.shipTypeId))
    : [];
  const locations = open ? groupLocations(group, systems, groupOf, routeIds, now) : [];
  return (
    <>
      <p>
        <LinkedLine
          group={group}
          systems={systems}
          now={now}
          kills={
            <button
              type="button"
              onClick={() => setOpen(true)}
              className={plainTextActionClassName()}
            />
          }
        />
        {ships.length > 0 && <> {t('travel.linkedKills.ships', { ships: ships.join(', ') })}</>}
      </p>
      {open && (
        <KillLocationModal
          open
          onClose={() => setOpen(false)}
          systemName={systemName(systems, group.lastSystemId)}
          title={t('travel.linkedKills.modalTitle', { pilots: pilotsText(t, group) })}
          locations={locations}
          hulls={hullClassKillCounts(group.kills, groupOf)}
          scope="system"
        />
      )}
    </>
  );
}

export function LinkedKillsLines({ routeIds }: { routeIds: readonly number[] }) {
  const groups = useLinkedKills(routeIds);
  const systems = useSolarSystemIndex();
  const now = useNow();
  if (groups.length === 0) return null;
  const onRoute = new Set(routeIds);
  return (
    <div className="space-y-1 text-xs text-text-dim">
      {groups.slice(0, MAX_GROUPS).map((group) => (
        <RouteLine
          key={group.kills[0]?.killmailId}
          group={group}
          systems={systems}
          routeIds={onRoute}
          now={now}
        />
      ))}
    </div>
  );
}

export function LinkedKillsMapLine({ routeIds }: { routeIds: readonly number[] }) {
  const groups = useLinkedKills(routeIds);
  const systems = useSolarSystemIndex();
  const now = useNow();
  const [group] = groups;
  if (!group) return null;
  const line = <LinkedLine group={group} systems={systems} now={now} kills={<Fragment />} />;
  return (
    <p className="truncate text-text-dim">
      <HintText content={line} onlyWhenTruncated>
        {line}
      </HintText>
    </p>
  );
}
