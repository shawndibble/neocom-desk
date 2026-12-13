import { useTranslation } from 'react-i18next';
import {
  DataTable,
  EmptyState,
  Panel,
  RowActionsMenu,
  type DataTableColumn,
} from '@/components/ui';
import { Pill, type PillTone } from '@/components/ui/Pill';
import { ATTENDANCE_KEEP_DAYS } from '@/engine/fleets/attendance';
import {
  attendanceWindow,
  fleetLength,
  opRoster,
  ROSTER_OUTCOMES,
  trackingGaps,
  type RosterOutcome,
  type RosterRow,
} from '@/engine/fleets/opView';
import type { FleetViewer } from '@/engine/fleets/ops';
import { attendanceEft, pilotEft } from '@/engine/fleets/pilotFit';
import type { FleetOp, FleetRole } from '@/engine/fleets/types';
import { DAY_MS } from '@/lib/age';
import { useIsPhone } from '@/lib/useIsPhone';
import { PilotName, ShipName } from './parts';
import { usePilotDialogs } from './PilotDialogs';
import { Timeline } from './Timeline';
import { useFleetClock } from './useFleetClock';
import { useHullNames, usePilotNames, useStandings, useSystemNames } from './useOpData';
import { usePhoneTable } from './usePhoneTable';
import { useRosterFilter } from './useRosterFilter';

const TONE: Record<RosterOutcome, PillTone> = {
  attended: 'success',
  'walk-in': 'accent',
  'no-show': 'danger',
  'not-invited': 'warning',
  maybe: 'neutral',
};

const NONE = '—';

export function RosterTab({
  op,
  mine,
  viewer,
}: {
  op: FleetOp;
  mine: ReadonlySet<number>;
  viewer: FleetViewer;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const clock = useFleetClock();
  const window = attendanceWindow(op, op.endedAt ?? 0);
  const gaps = trackingGaps(op, window);
  const rows = opRoster(op);
  const pilotName = usePilotNames(op);
  const shipName = useHullNames(op);
  const systems = useSystemNames(rows.flatMap((row) => row.flown?.systemId ?? []));
  const standings = useStandings(rows.map((row) => row.characterId));
  const { menuItems, dialogs } = usePilotDialogs(op);
  const roleByHull = new Map<number, FleetRole>(op.fits.map((f) => [f.shipTypeId, f.role]));

  const nameOf = (row: RosterRow) =>
    row.name ?? pilotName(row.characterId) ?? t('fleets.op.unnamedPilot');
  const roleOf = (row: RosterRow) =>
    row.entry?.role ?? (row.flown && roleByHull.get(row.flown.shipTypeId)) ?? null;
  const outcomeLabel = (row: RosterRow) => t(`fleets.roster.outcomes.${row.outcome}`);
  const outcome = (row: RosterRow) => <Pill tone={TONE[row.outcome]}>{outcomeLabel(row)}</Pill>;
  const signedShip = (row: RosterRow) =>
    row.signedShipTypeId === null ? (
      NONE
    ) : (
      <ShipName
        typeId={row.signedShipTypeId}
        name={shipName(row.signedShipTypeId)}
        eft={row.entry && pilotEft(op, row.entry)}
      />
    );
  const flownShip = (row: RosterRow) =>
    row.flown === null ? (
      NONE
    ) : (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <ShipName
          typeId={row.flown.shipTypeId}
          name={shipName(row.flown.shipTypeId)}
          eft={attendanceEft(op, row.characterId, row.flown.shipTypeId)}
        />
        {op.fits.length > 0 && !roleByHull.has(row.flown.shipTypeId) && (
          <Pill>{t('fleets.attendance.notListed')}</Pill>
        )}
      </span>
    );
  const left = (row: RosterRow) => (row.flown?.leftAt ? clock.when(row.flown.leftAt) : NONE);
  const system = (row: RosterRow) =>
    row.flown ? (systems?.get(row.flown.systemId) ?? `#${row.flown.systemId}`) : NONE;

  const columns: DataTableColumn<RosterRow>[] = [
    {
      id: 'pilot',
      header: t('fleets.signups.pilot'),
      primary: true,
      sortValue: nameOf,
      render: (row) => (
        <PilotName
          characterId={row.characterId}
          name={row.name ?? pilotName(row.characterId)}
          standing={standings?.get(row.characterId)}
          detail={
            phone ? (
              <>
                {row.flown ? flownShip(row) : signedShip(row)}
                {row.flown &&
                  row.signedShipTypeId !== null &&
                  row.signedShipTypeId !== row.flown.shipTypeId && (
                    <span>
                      {t('fleets.roster.signedUp')}: {signedShip(row)}
                    </span>
                  )}
                {row.flown?.leftAt && (
                  <span>{t('fleets.signups.left', { time: clock.when(row.flown.leftAt) })}</span>
                )}
              </>
            ) : undefined
          }
        />
      ),
    },
    {
      id: 'outcome',
      header: t('fleets.roster.outcome'),
      phoneHidden: true,
      sortValue: (row) => ROSTER_OUTCOMES.indexOf(row.outcome),
      render: outcome,
    },
    {
      id: 'signed',
      header: t('fleets.roster.signedUp'),
      phoneHidden: true,
      sortValue: (row) => (row.signedShipTypeId === null ? '' : shipName(row.signedShipTypeId)),
      render: signedShip,
    },
    {
      id: 'flew',
      header: t('fleets.roster.flew'),
      phoneHidden: true,
      sortValue: (row) => (row.flown ? shipName(row.flown.shipTypeId) : ''),
      render: flownShip,
    },
    {
      id: 'time',
      header: t('fleets.attendance.time'),
      align: 'right',
      cardCorner: true,
      sortValue: (row) => row.flown?.ms ?? -1,
      render: (row) =>
        row.flown ? <span className="whitespace-nowrap">{fleetLength(row.flown.ms)}</span> : NONE,
    },
    {
      id: 'left',
      header: t('fleets.roster.left'),
      phoneHidden: true,
      sortValue: (row) => row.flown?.leftAt ?? 0,
      render: left,
    },
    {
      id: 'system',
      header: t('fleets.attendance.lastSystem'),
      phoneHidden: true,
      sortValue: system,
      render: system,
    },
    {
      id: 'timeline',
      header: clock.ranges([window]),
      stackEdge: 'below',
      sortValue: (row) => row.flown?.firstSeenAt ?? 0,
      render: (row) =>
        row.flown ? (
          <Timeline pilot={nameOf(row)} row={row.flown} gaps={gaps} window={window} />
        ) : null,
    },
  ];

  const { shown, bar, searchable } = useRosterFilter(rows, nameOf, roleOf);
  const { table, picker } = usePhoneTable(columns, shown, {
    columnId: 'time',
    direction: 'desc',
  });

  return (
    <Panel
      title={t('fleets.roster.title')}
      meta={
        rows.length > 0
          ? t('fleets.roster.meta', {
              count: rows.length,
              length: fleetLength(window.to - window.from),
            })
          : undefined
      }
      actions={searchable ? undefined : picker}
      padded={false}
    >
      {op.endedAt !== null && rows.length > 0 && (
        <p className="px-3 py-2 text-xs text-text-dim">
          {t('fleets.attendance.kept', {
            date: clock.day(op.endedAt + ATTENDANCE_KEEP_DAYS * DAY_MS),
          })}
        </p>
      )}
      {gaps.length > 0 && (
        <p className="px-3 py-2 text-xs text-warning">
          {t('fleets.attendance.gapNote', { times: clock.ranges(gaps) })}
        </p>
      )}
      {bar(picker)}
      {rows.length === 0 ? (
        <EmptyState title={t('fleets.roster.empty')} hint={t('fleets.roster.emptyHint')} />
      ) : (
        <DataTable
          {...table}
          label={t('fleets.roster.title')}
          stackLayout="dense"
          groupBy={{
            key: (row) => row.outcome,
            minSize: 1,
            allWidths: true,
            defaultExpanded: () => true,
            groupCompare: (a, b) =>
              ROSTER_OUTCOMES.indexOf(a[0]!.outcome) - ROSTER_OUTCOMES.indexOf(b[0]!.outcome),
            renderHeader: (group) => (
              <span className="text-xs font-semibold uppercase">
                {outcomeLabel(group[0]!)} · {group.length}
              </span>
            ),
          }}
          rowKey={(row) => row.characterId}
          rowMoreActions
          rowContextMenu={(row, tr) => (
            <RowActionsMenu
              name={nameOf(row)}
              modal={false}
              linksKeepBrowserMenu
              items={menuItems(
                {
                  characterId: row.characterId,
                  name: nameOf(row),
                  eft: row.flown
                    ? attendanceEft(op, row.characterId, row.flown.shipTypeId)
                    : row.entry && pilotEft(op, row.entry),
                },
                { checks: (viewer.creator || viewer.boss) && !mine.has(row.characterId) }
              )}
            >
              {tr}
            </RowActionsMenu>
          )}
        />
      )}
      {dialogs}
    </Panel>
  );
}
