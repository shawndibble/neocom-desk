import { fixed1 } from '@/lib/fixedFormat';
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { figureOpenerClassName } from '@/components/ui/controlStyles';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { SystemNote, SystemNoteAnchor, SystemNoteMenuItem } from './SystemNote';
import { SetWaypointMenuItem } from './SetWaypointMenuItem';
import { SystemShowInfoMenuItem } from './starMap/systemMenuItems';
import { systemZkillUrl } from '@/lib/zkillboard';
import { useSystemNotes } from './systemNotes';
import { SecurityStatus } from '@/components/SecurityStatus';
import { HintText } from '@/components/ui/HintText';
import {
  DataTable,
  DataTableDenseCell,
  InfoTooltip,
  MenuGroup,
  MenuItem,
  RowActionsMenu,
  RowMoreActions,
  Spinner,
  Tooltip,
  type DataTableColumn,
  type DataTableGroupBy,
} from '@/components/ui';
import {
  foldQuietStretches,
  isWormholeSystem,
  type RouteSafetyRow,
} from '@/engine/route/routeSafety';
import { BridgeStepLine, type BridgeStep } from './BridgeStepLine';
import { HoleStepLine, type HoleStep } from './HoleStepLine';
import { shipKillHeatColor } from '@/engine/route/killHeat';
import { RecentKillsCell, RecentKillsDetail } from './RecentKillsCell';
import { useIsPhone } from '@/lib/useIsPhone';
import { LawlessTag } from './LawlessTag';
import { routeSystemName } from './routeSystemName';
import type { RouteKillsCell } from './useRouteKills';
import type { RouteSafetyTripRow } from './useRouteSafety';
import { formatNumber } from '@/lib/numberLocale';
import { formatDuration } from '@/lib/duration';
import type { JumpWait } from '@/engine/route/jumpLegs';
import type { DockPlace } from '@/engine/route/docks';
import { useRouteDocks } from '@/features/route/routeDocks';
import { DockCountMark, DockMark } from './DockMark';

type DocksOf = (systemId: number) => readonly DockPlace[] | null;

type TableRow = RouteSafetyTripRow | HoleStep | BridgeStep;

function isHoleStep(row: TableRow): row is HoleStep | BridgeStep {
  return 'hole' in row || 'bridge' in row;
}

function systemColumn(column: DataTableColumn<RouteSafetyTripRow>): DataTableColumn<TableRow> {
  const { render, cellClassName, sortValue, cardHiddenWhen, ...rest } = column;
  return {
    ...rest,
    render: (row) => (isHoleStep(row) ? null : render(row)),
    cellClassName: cellClassName && ((row) => (isHoleStep(row) ? undefined : cellClassName(row))),
    sortValue: sortValue && ((row) => (isHoleStep(row) ? undefined : sortValue(row))),
    cardHiddenWhen: cardHiddenWhen && ((row) => (isHoleStep(row) ? false : cardHiddenWhen(row))),
  };
}

function withHoleSteps(rows: readonly RouteSafetyTripRow[]): TableRow[] {
  const out: TableRow[] = [];
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    if (previous) {
      if (row.entry?.kind === 'hole') out.push({ from: previous, to: row, hole: row.entry.hole });
      else if (row.entry?.kind === 'bridge') {
        out.push({ from: previous, to: row, bridge: row.entry.gate });
      }
    }
    out.push(row);
  });
  return out;
}

const DASH = '—';

function count(value: number | null): string {
  return value === null ? DASH : formatNumber(value);
}

function zkillCountOf(cell: RouteKillsCell): number | null {
  return cell.status === 'ready' ? cell.summary.count : null;
}

export interface KillWindow {
  day: boolean;
  onToggle: () => void;
  killsOf: (systemId: number) => RouteKillsCell;
}

function KillWindowToggle({ killWindow, children }: { killWindow: KillWindow; children: string }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={killWindow.onToggle}
      aria-label={t(killWindow.day ? 'travel.killWindow.toHour' : 'travel.killWindow.toDay', {
        label: children,
      })}
      className={`${figureOpenerClassName} [text-transform:inherit]`}
    >
      {children}
    </button>
  );
}

function activityOf(row: RouteSafetyRow, day: boolean, cell: RouteKillsCell) {
  if (!day) return { ships: row.shipKills, pods: row.podKills, jumps: row.jumps };
  const summary = cell.status === 'ready' ? cell.summary : null;
  return {
    ships: summary && summary.ships,
    pods: summary && summary.pods,
    jumps: null,
  };
}

function Activity({ row, day, cell }: { row: RouteSafetyRow; day: boolean; cell: RouteKillsCell }) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  if (day && cell.status === 'loading')
    return <Spinner size="sm" label={t('travel.kills.loading')} />;
  if (!day && isWormholeSystem(row.systemId)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-text-dim">
        <span>{t('travel.notApplicable')}</span>
        <InfoTooltip
          glyph="info"
          label={t('travel.wormholeSpace')}
          content={t('travel.wormholeSpace')}
        />
      </span>
    );
  }
  const activity = activityOf(row, day, cell);
  const figures = [
    {
      key: 'ships',
      value: activity.ships,
      unit: t('travel.lastHour.ships'),
      color: day ? undefined : (shipKillHeatColor(activity.ships ?? 0) ?? undefined),
      className: undefined,
    },
    {
      key: 'pods',
      value: activity.pods,
      unit: t('travel.lastHour.pods'),
      color: undefined,
      className: (activity.pods ?? 0) > 0 ? 'text-danger' : undefined,
    },
    {
      key: 'jumps',
      value: activity.jumps,
      unit: t('travel.lastHour.jumps'),
      color: undefined,
      className: undefined,
    },
  ].filter((figure) => !isPhone || figure.key === 'jumps' || figure.value !== 0);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
      {figures.map((figure, index) => (
        <span key={figure.key} className="inline-flex items-center gap-1.5">
          {index > 0 && (
            <span aria-hidden="true" className="text-text-faint">
              ·
            </span>
          )}
          <span
            className={figure.className}
            style={figure.color ? { color: figure.color } : undefined}
          >
            {count(figure.value)}
          </span>
          <span className="sm:sr-only">{figure.unit}</span>
        </span>
      ))}
    </span>
  );
}

function useColumns(
  killWindow: KillWindow,
  docksOf: DocksOf,
  waitOf: ReadonlyMap<number, string>,
  noteOpen: number | null,
  setNoteOpen: Dispatch<SetStateAction<number | null>>
): DataTableColumn<TableRow>[] {
  const { t } = useTranslation();
  const { day, killsOf } = killWindow;
  const lastHeader = t(day ? 'travel.col.lastDay' : 'travel.col.lastHour');
  const windowShort = t(day ? 'travel.killWindow.day' : 'travel.killWindow.hour');
  const columns: DataTableColumn<RouteSafetyTripRow>[] = [
    {
      id: 'system',
      header: t('travel.col.system'),
      primary: true,
      render: (row) => (
        <DataTableDenseCell>
          <span className="font-semibold whitespace-nowrap">{row.name ?? DASH}</span>
          <DockMark docks={docksOf(row.systemId)} jumpLanding={row.entry?.kind === 'jump'} />
          {waitOf.has(row.systemId) && (
            <span className="text-[0.6875rem] whitespace-nowrap text-text-dim">
              {t('travel.jumpDrive.wait', { time: waitOf.get(row.systemId) })}
            </span>
          )}
          <SystemNote systemId={row.systemId} name={routeSystemName(row)} />
          {row.chokepoint && (
            <HintText
              content={t('travel.chokepointHint')}
              className="text-[0.6875rem] whitespace-nowrap text-warning"
            >
              {t('travel.chokepoint')}
            </HintText>
          )}
          {row.lawless && <LawlessTag />}
        </DataTableDenseCell>
      ),
    },
    {
      id: 'security',
      header: t('travel.col.security'),
      align: 'right',
      cardCorner: true,
      render: (row) => (row.security === null ? DASH : <SecurityStatus security={row.security} />),
    },
    {
      id: 'region',
      header: t('travel.col.region'),
      className: 'text-text-dim',
      render: (row) => (
        <Tooltip content={row.regionName ?? ''}>
          <span className="inline-block max-w-[12rem] truncate align-bottom">
            {row.regionName ?? DASH}
          </span>
        </Tooltip>
      ),
    },
    {
      id: 'lastHour',
      header: lastHeader,
      headerContent: <KillWindowToggle killWindow={killWindow}>{lastHeader}</KillWindowToggle>,
      headerTooltip: t(day ? 'travel.col.lastDayHint' : 'travel.col.lastHourHint'),
      align: 'right',
      render: (row) => <Activity row={row} day={day} cell={killsOf(row.systemId)} />,
    },
    {
      id: 'recentKills',
      header: t('travel.col.recentKills', { window: windowShort }),
      headerContent: (
        <span>
          <Trans
            i18nKey="travel.col.recentKillsToggle"
            components={{
              toggle: <KillWindowToggle killWindow={killWindow}>{windowShort}</KillWindowToggle>,
            }}
          />
        </span>
      ),
      render: (row) => (
        <RecentKillsCell
          systemId={row.systemId}
          systemName={routeSystemName(row)}
          cell={killsOf(row.systemId)}
        />
      ),
    },
    {
      id: 'avoid',
      header: t('travel.col.avoid'),
      headerClassName: 'sr-only',
      align: 'right',
      stackEdge: 'end',
      render: (row) => (
        <SystemNoteAnchor
          systemId={row.systemId}
          name={routeSystemName(row)}
          open={noteOpen === row.systemId}
          onOpenChange={(open) =>
            setNoteOpen((current) =>
              open ? row.systemId : current === row.systemId ? null : current
            )
          }
        >
          <RowMoreActions />
        </SystemNoteAnchor>
      ),
    },
  ];
  return columns.map(systemColumn);
}

function RowMenuItems({
  row,
  onAvoid,
  onNote,
}: {
  row: RouteSafetyRow;
  onAvoid: (() => void) | null;
  onNote: () => void;
}) {
  const { t } = useTranslation();
  const name = routeSystemName(row);
  return (
    <>
      <MenuGroup id="primary" size={onAvoid ? 2 : 1}>
        <SystemNoteMenuItem systemId={row.systemId} onSelect={onNote} />
        {onAvoid && <MenuItem onSelect={onAvoid}>{t('travel.avoid.action')}</MenuItem>}
      </MenuGroup>
      <MenuGroup id="game" size={1}>
        <SetWaypointMenuItem
          locationId={row.systemId}
          placeName={name}
          withViewRoute={false}
          withEvery={false}
        />
      </MenuGroup>
      <MenuGroup id="other">
        <SystemShowInfoMenuItem systemId={row.systemId} />
        <MenuItem asChild>
          <ExternalLink
            variant="bare"
            href={systemZkillUrl(row.systemId)}
            aria-label={t('travel.zkillboardLabel', { system: name })}
          >
            {t('travel.zkillboard')}
          </ExternalLink>
        </MenuItem>
      </MenuGroup>
    </>
  );
}

function RowDetail({ row, cell }: { row: RouteSafetyRow; cell: RouteKillsCell }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1 text-sm">
      <p>{t('travel.detail.npcKills', { count: count(row.npcKills) })}</p>
      <RecentKillsDetail cell={cell} systemId={row.systemId} systemName={routeSystemName(row)} />
    </div>
  );
}

export interface HoleRowProps {
  holesFetchedAt?: Date | null;
  now?: number;
}

export function RouteSystemsTable({
  rows,
  killWindow,
  avoidAction,
  label,
  holesFetchedAt = null,
  now = 0,
  waits = [],
}: {
  rows: readonly RouteSafetyTripRow[];
  waits?: readonly JumpWait[];
  killWindow: KillWindow;
  avoidAction: (row: RouteSafetyRow) => (() => void) | null;
  label: string;
} & HoleRowProps) {
  const { t } = useTranslation();
  const [noteOpen, setNoteOpen] = useState<number | null>(null);
  const { bySystem } = useRouteDocks();
  const docksOf: DocksOf = (systemId) => (bySystem ? (bySystem.get(systemId) ?? []) : null);
  const { killsOf } = killWindow;
  const waitOf = new Map<number, string>();
  for (const { systemId, minutes } of waits) {
    const whole = Math.round(minutes);
    if (whole > 0) waitOf.set(systemId, formatDuration(whole * 60));
  }
  const columns = useColumns(killWindow, docksOf, waitOf, noteOpen, setNoteOpen);
  useEffect(() => {
    void useSystemNotes.getState().hydrate();
  }, []);
  const tableRows = withHoleSteps(rows);
  const pinned = new Set([
    ...tableRows.flatMap((row) => (isHoleStep(row) ? [row.from.systemId, row.to.systemId] : [])),
    ...waitOf.keys(),
  ]);
  const stretches = foldQuietStretches(rows, (systemId) => zkillCountOf(killsOf(systemId)), pinned);
  const foldKey = new Map<number, string>();
  const lowestOf = new Map<string, number>();
  for (const stretch of stretches) {
    if (stretch.kind !== 'quiet') continue;
    const key = `quiet:${stretch.rows[0]?.systemId}`;
    lowestOf.set(key, stretch.lowestSecurity);
    for (const row of stretch.rows) foldKey.set(row.systemId, key);
  }

  const groupBy: DataTableGroupBy<TableRow> = {
    allWidths: true,
    key: (row) => (isHoleStep(row) ? null : (foldKey.get(row.systemId) ?? null)),
    renderHeader: (tableMembers) => {
      const members = tableMembers.filter((row): row is RouteSafetyTripRow => !isHoleStep(row));
      const first = members[0];
      const last = members[members.length - 1];
      const lowest = first ? lowestOf.get(foldKey.get(first.systemId) ?? '') : undefined;
      const docked = members.filter((row) => (docksOf(row.systemId)?.length ?? 0) > 0).length;
      return (
        <span className="flex min-w-0 items-center gap-1.5 text-text-dim">
          <span className="block sm:truncate">
            {t(killWindow.day ? 'travel.foldDay' : 'travel.fold', {
              count: members.length,
              from: first ? routeSystemName(first) : '',
              to: last ? routeSystemName(last) : '',
              security: lowest === undefined ? DASH : fixed1(lowest),
            })}
          </span>
          <DockCountMark count={docked} />
        </span>
      );
    },
  };

  return (
    <DataTable
      columns={columns}
      rows={tableRows}
      rowKey={(row) =>
        isHoleStep(row)
          ? `${'hole' in row ? 'hole' : 'bridge'}:${row.from.systemId}-${row.to.systemId}`
          : String(row.systemId)
      }
      label={label}
      stackLayout="dense"
      groupBy={groupBy}
      fullWidthRow={(row) =>
        !isHoleStep(row) ? null : 'hole' in row ? (
          <HoleStepLine step={row} fetchedAt={holesFetchedAt} now={now} />
        ) : (
          <BridgeStepLine step={row} />
        )
      }
      rowClassName={(row) => (isHoleStep(row) ? 'bg-panel-2' : undefined)}
      rowContextMenu={(row, tr) =>
        isHoleStep(row) ? (
          tr
        ) : (
          <RowActionsMenu
            name={routeSystemName(row)}
            onCloseAutoFocus={(event) => {
              if (noteOpen !== null) event.preventDefault();
            }}
            items={
              <RowMenuItems
                row={row}
                onAvoid={avoidAction(row)}
                onNote={() => setNoteOpen(row.systemId)}
              />
            }
          >
            {tr}
          </RowActionsMenu>
        )
      }
      expandableRow={{
        leadingIcon: true,
        renderDetail: (row) =>
          isHoleStep(row) ? null : <RowDetail row={row} cell={killsOf(row.systemId)} />,
      }}
    />
  );
}
