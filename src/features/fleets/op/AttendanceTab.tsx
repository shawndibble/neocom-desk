import { useTranslation } from 'react-i18next';
import {
  DataTable,
  EmptyState,
  Panel,
  RowActionsMenu,
  Tooltip,
  type DataTableColumn,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import {
  attendanceRows,
  attendanceWindow,
  fleetLength,
  timelineSegments,
  trackingGaps,
  trackingView,
  type AttendanceRow,
  type TimeWindow,
} from '@/engine/fleets/opView';
import type { FleetViewer } from '@/engine/fleets/ops';
import { attendanceEft } from '@/engine/fleets/pilotFit';
import type { FleetOp, FleetRole } from '@/engine/fleets/types';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { usePilotDialogs } from './PilotDialogs';
import { NoSignUpPill, PilotName, ShipName } from './parts';
import { useFleetClock } from './useFleetClock';
import { useHullNames, usePilotNames, useStandings, useSystemNames } from './useOpData';
import { usePhoneTable } from './usePhoneTable';
import { useRosterFilter } from './useRosterFilter';

export function Timeline({
  pilot,
  row,
  gaps,
  window,
}: {
  pilot: string;
  row: AttendanceRow;
  gaps: readonly TimeWindow[];
  window: TimeWindow;
}) {
  const { t } = useTranslation();
  const clock = useFleetClock();
  const merged = row.spans.reduce<TimeWindow[]>((all, span) => {
    const last = all.at(-1);
    if (last && last.to === span.from) all[all.length - 1] = { from: last.from, to: span.to };
    else all.push({ from: span.from, to: span.to });
    return all;
  }, []);
  const times = [
    t('fleets.attendance.inFleetTimes', { times: clock.ranges(merged) }),
    ...(gaps.length > 0 ? [t('fleets.attendance.gapTimes', { times: clock.ranges(gaps) })] : []),
  ].join('. ');
  return (
    <Tooltip content={times} openOnTap>
      <span
        role="img"
        aria-label={`${pilot}: ${times}`}
        className="relative block h-2 w-40 rounded-xs bg-panel-2 max-sm:w-full"
      >
        {timelineSegments(row.spans, gaps, window).map((segment) => (
          <span
            key={`${segment.kind}:${segment.from}`}
            className={`absolute inset-y-0 rounded-xs ${
              segment.kind === 'fleet'
                ? 'bg-accent'
                : 'border border-dashed border-warning bg-transparent'
            }`}
            style={{ left: `${segment.from}%`, width: `${segment.width}%` }}
          />
        ))}
      </span>
    </Tooltip>
  );
}

export function AttendanceTab({ op, viewer }: { op: FleetOp; viewer: FleetViewer }) {
  const { t } = useTranslation();
  const clock = useFleetClock();
  const now = useTicker(MINUTE_MS / 4);
  const view = trackingView(op, now, viewer.boss);
  const current = view === 'running' || view === 'by-other';
  const window = attendanceWindow(op, now);
  const gaps = trackingGaps(op, window);
  const rows = attendanceRows(op);
  const pilotName = usePilotNames(op);
  const shipName = useHullNames(op);
  const systems = useSystemNames(rows.map((r) => r.systemId));
  const standings = useStandings(rows.map((r) => r.characterId));
  const { menuItems, dialogs } = usePilotDialogs(op);
  const nameOf = (row: AttendanceRow) => pilotName(row.characterId) ?? t('fleets.op.unnamedPilot');
  const roleByHull = new Map<number, FleetRole>(op.fits.map((f) => [f.shipTypeId, f.role]));
  const system = (row: AttendanceRow) => systems?.get(row.systemId) ?? `#${row.systemId}`;

  const columns: DataTableColumn<AttendanceRow>[] = [
    {
      id: 'pilot',
      header: t('fleets.signups.pilot'),
      primary: true,
      sortValue: nameOf,
      render: (row) => (
        <PilotName
          characterId={row.characterId}
          name={pilotName(row.characterId)}
          standing={standings?.get(row.characterId)}
          mark={op.takesSignUps && row.walkIn ? <NoSignUpPill /> : undefined}
        />
      ),
    },
    {
      id: 'ship',
      header: t('fleets.signups.ship'),
      sortValue: (row) => shipName(row.shipTypeId),
      render: (row) => (
        <ShipName
          typeId={row.shipTypeId}
          name={shipName(row.shipTypeId)}
          eft={attendanceEft(op, row.characterId, row.shipTypeId)}
        />
      ),
    },
    {
      id: 'system',
      header: t('fleets.attendance.system'),
      sortValue: system,
      render: system,
    },
    {
      id: 'time',
      header: t('fleets.attendance.time'),
      align: 'right',
      cardCorner: true,
      sortValue: (row) => row.ms,
      render: (row) => fleetLength(row.ms),
    },
    {
      id: 'timeline',
      header: clock.ranges([window]),
      stackEdge: 'below',
      sortValue: (row) => row.firstSeenAt,
      render: (row) => <Timeline pilot={nameOf(row)} row={row} gaps={gaps} window={window} />,
    },
    ...(op.fits.length > 0
      ? [
          {
            id: 'doctrine',
            header: t('fleets.attendance.doctrine'),
            sortValue: (row: AttendanceRow) => (roleByHull.has(row.shipTypeId) ? 1 : 0),
            render: (row: AttendanceRow) =>
              roleByHull.has(row.shipTypeId) ? (
                <span data-dense-omit="">
                  <Pill tone="success">{t('fleets.attendance.onDoctrine')}</Pill>
                </span>
              ) : (
                <Pill>{t('fleets.attendance.notListed')}</Pill>
              ),
          },
        ]
      : []),
  ];

  const { shown, bar, searchable } = useRosterFilter(
    rows,
    nameOf,
    (row) => roleByHull.get(row.shipTypeId) ?? null
  );
  const { table, picker } = usePhoneTable(columns, shown, {
    columnId: 'time',
    direction: 'desc',
  });
  const inFleet = rows.filter((row) => row.inFleet).length;
  const lastRead = op.attendance.lastReadAt;
  const meta =
    !current && lastRead !== null
      ? t('fleets.attendance.metaLast', {
          count: inFleet,
          seen: rows.length,
          time: clock.when(lastRead),
        })
      : t(
          viewer.creator || viewer.boss
            ? 'fleets.attendance.metaLive'
            : 'fleets.attendance.metaMember',
          { count: inFleet, seen: rows.length }
        );

  return (
    <Panel
      title={t(current ? 'fleets.attendance.titleLive' : 'fleets.attendance.titleLast')}
      meta={rows.length > 0 ? meta : undefined}
      actions={searchable ? undefined : picker}
      padded={false}
    >
      {gaps.length > 0 && (
        <p className="px-3 py-2 text-xs text-warning">
          {t('fleets.attendance.gapNote', { times: clock.ranges(gaps) })}
        </p>
      )}
      {bar(picker)}
      {rows.length === 0 ? (
        <EmptyState title={t('fleets.attendance.empty')} hint={t('fleets.attendance.emptyHint')} />
      ) : (
        <DataTable
          {...table}
          label={t('fleets.attendance.title')}
          stackLayout="dense"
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
                  eft: attendanceEft(op, row.characterId, row.shipTypeId),
                },
                { checks: viewer.creator }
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
