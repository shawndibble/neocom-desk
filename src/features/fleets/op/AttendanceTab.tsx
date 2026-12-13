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
import { ATTENDANCE_KEEP_DAYS } from '@/engine/fleets/attendance';
import {
  attendanceRows,
  attendanceWindow,
  fleetLength,
  timelineSegments,
  trackingGaps,
  type AttendanceRow,
  type TimeWindow,
} from '@/engine/fleets/opView';
import { opState, type FleetViewer } from '@/engine/fleets/ops';
import type { FleetOp, FleetRole } from '@/engine/fleets/types';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { usePilotDialogs } from './PilotDialogs';
import { NoSignUpPill, PilotName, ShipName } from './parts';
import { useFleetClock } from './useFleetClock';
import { useHullNames, usePilotNames, useStandings, useSystemNames } from './useOpData';
import { usePhoneTable } from './usePhoneTable';
import { useRosterFilter } from './useRosterFilter';

function Timeline({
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
  const range = (spans: readonly TimeWindow[]) =>
    spans
      .map((s) => t('fleets.attendance.range', { from: clock.time(s.from), to: clock.time(s.to) }))
      .join(', ') + clock.zone;
  const merged = row.spans.reduce<TimeWindow[]>((all, span) => {
    const last = all.at(-1);
    if (last && last.to === span.from) all[all.length - 1] = { from: last.from, to: span.to };
    else all.push({ from: span.from, to: span.to });
    return all;
  }, []);
  const times = [
    t('fleets.attendance.inFleetTimes', { times: range(merged) }),
    ...(gaps.length > 0 ? [t('fleets.attendance.gapTimes', { times: range(gaps) })] : []),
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
  const live = opState(op) === 'live';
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
      render: (row) => <ShipName typeId={row.shipTypeId} name={shipName(row.shipTypeId)} />,
    },
    {
      id: 'system',
      header: t(live ? 'fleets.attendance.system' : 'fleets.attendance.lastSystem'),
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
      header: t('fleets.attendance.range', {
        from: clock.time(window.from),
        to: clock.time(window.to),
      }),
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

  const current = live ? rows.filter((row) => row.inFleet) : [];
  const { shown, bar, searchable } = useRosterFilter(
    rows,
    nameOf,
    (row) => roleByHull.get(row.shipTypeId) ?? null
  );
  const { table, picker } = usePhoneTable(columns, shown, {
    columnId: 'time',
    direction: 'desc',
  });
  const meta = live
    ? t(
        viewer.creator || viewer.boss
          ? 'fleets.attendance.metaLive'
          : 'fleets.attendance.metaMember',
        { count: current.length, seen: rows.length }
      )
    : t('fleets.attendance.metaDone', {
        count: rows.length,
        length: fleetLength(window.to - window.from),
      });

  return (
    <Panel
      title={t(live ? 'fleets.attendance.titleLive' : 'fleets.attendance.title')}
      meta={rows.length > 0 ? meta : undefined}
      actions={searchable ? undefined : picker}
      padded={false}
    >
      {!live && rows.length > 0 && (
        <p className="px-3 py-2 text-xs text-text-dim">
          {t('fleets.attendance.kept', {
            date: clock.when((op.endedAt ?? window.to) + ATTENDANCE_KEEP_DAYS * DAY_MS),
          })}
        </p>
      )}
      {gaps.length > 0 && (
        <p className="px-3 py-2 text-xs text-warning">
          {t('fleets.attendance.gapNote', {
            times:
              gaps
                .map((gap) =>
                  t('fleets.attendance.range', {
                    from: clock.time(gap.from),
                    to: clock.time(gap.to),
                  })
                )
                .join(', ') + clock.zone,
          })}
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
                { characterId: row.characterId, name: nameOf(row), eft: null },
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
