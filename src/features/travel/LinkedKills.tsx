import { Fragment, useState, type ReactElement } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { plainTextActionClassName } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { systemKillLocations, type LinkedKillGroup } from '@/engine/route/linkedKills';
import { hullClassKillCounts, minutesBefore } from '@/engine/route/recentKills';
import { securityBand } from '@/engine/securityStatus';
import { useSolarSystemIndex } from '@/features/route/useSolarSystems';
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

type SystemIndex = ReadonlyMap<number, SolarSystemEntry> | null;

function systemName(systems: SystemIndex, systemId: number): string {
  return systems?.get(systemId)?.name ?? String(systemId);
}

function pilotsText(t: Translate, group: LinkedKillGroup): string {
  return t('travel.linkedKills.pilots', { count: group.pilots });
}

function lineText(t: Translate, group: LinkedKillGroup, systems: SystemIndex, now: number) {
  const values = {
    pilots: pilotsText(t, group),
    kills: t('travel.linkedKills.kills', { count: group.kills.length }),
    systems: group.systems,
    minutes: t('travel.linkedKills.minutes', {
      count: Math.max(1, minutesBefore(now, group.firstTime)),
    }),
    system: systemName(systems, group.lastSystemId),
    ago: t('travel.linkedKills.ago', { count: minutesBefore(now, group.lastTime) }),
  };
  if (group.lastJumps === null) return { key: 'travel.linkedKills.lineNoJumps', values };
  const distance =
    group.lastJumps === 0
      ? t('travel.linkedKills.onRoute')
      : t('travel.linkedKills.jumps', { count: group.lastJumps });
  return { key: 'travel.linkedKills.line', values: { ...values, distance } };
}

function LinkedLine({
  group,
  systems,
  now,
  kills,
}: {
  group: LinkedKillGroup;
  systems: SystemIndex;
  now: number;
  kills: ReactElement;
}) {
  const { t } = useTranslation();
  const { key, values } = lineText(t, group, systems, now);
  return <Trans i18nKey={key} values={values} components={{ kills }} />;
}

const UNKNOWN_TYPE_GROUP = () => undefined;

function RouteLine({
  group,
  systems,
  now,
  onOpen,
}: {
  group: LinkedKillGroup;
  systems: SystemIndex;
  now: number;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const typeLabel = useTypeLabel();
  const ships = typeLabel
    ? group.ships.slice(0, MAX_SHIPS).map((ship) => typeLabel(ship.shipTypeId))
    : [];
  return (
    <p>
      <LinkedLine
        group={group}
        systems={systems}
        now={now}
        kills={<button type="button" onClick={onOpen} className={plainTextActionClassName()} />}
      />
      {ships.length > 0 && <> {t('travel.linkedKills.ships', { ships: ships.join(', ') })}</>}
    </p>
  );
}

export function LinkedKillsLines({ routeIds }: { routeIds: readonly number[] }) {
  const { t } = useTranslation();
  const groups = useLinkedKills(routeIds);
  const systems = useSolarSystemIndex();
  const now = useNow();
  const [opened, setOpened] = useState<LinkedKillGroup | null>(null);
  const groupOf = useAsyncLoad(loadTypeGroups).data ?? UNKNOWN_TYPE_GROUP;
  if (groups.length === 0 && opened === null) return null;
  return (
    <div className="space-y-1 text-xs text-text-dim">
      {groups.slice(0, MAX_GROUPS).map((group) => (
        <RouteLine
          key={group.id}
          group={group}
          systems={systems}
          now={now}
          onOpen={() => setOpened(group)}
        />
      ))}
      {opened && (
        <KillLocationModal
          open
          onClose={() => setOpened(null)}
          title={t('travel.linkedKills.modalTitle', { pilots: pilotsText(t, opened) })}
          locations={systemKillLocations(opened.kills, {
            groupOf,
            bandOf: (id) => {
              const security = systems?.get(id)?.security;
              return security === undefined ? null : securityBand(security);
            },
            nameOf: (id) => systemName(systems, id),
            routeIds: new Set(routeIds),
            now,
          })}
          hulls={hullClassKillCounts(opened.kills, groupOf)}
        />
      )}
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
    <p className="max-w-md truncate text-text-dim">
      <HintText content={line} onlyWhenTruncated>
        {line}
      </HintText>
    </p>
  );
}
