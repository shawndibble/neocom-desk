import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  DataTable,
  EmptyState,
  entityLinkClassName,
  PageHeader,
  Panel,
  SegmentedControl,
  Spinner,
  type DataTableColumn,
} from '@/components/ui';
import { fleetStats, type FleetBossStat, type FleetRegular } from '@/engine/fleets/stats';
import { opState } from '@/engine/fleets/ops';
import type { FleetOp } from '@/engine/fleets/types';
import { useCharacters } from '@/features/character/useCharacters';
import { usePartyNames } from '@/features/character/usePartyNames';
import { setPilotRecord, useFleetOps, useFleetPilots } from '@/features/fleets/fleetStore';
import { PilotName } from '@/features/fleets/op/parts';
import { usePhoneTable } from '@/features/fleets/op/usePhoneTable';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { formatDuration } from '@/lib/duration';
import { useTicker } from '@/lib/ticker';
import { StatCallouts } from '@/features/fleets/StatCallouts';

type Whose = 'mine' | 'corp' | 'alliance' | 'community';

const WHOSE: readonly Whose[] = ['mine', 'corp', 'alliance', 'community'];

function ownedBy(op: FleetOp, whose: Whose, mine: ReadonlySet<number>): boolean {
  if (whose === 'mine') return mine.has(op.characterId) || mine.has(op.bossId);
  return op.audience.kind === whose;
}

export function FleetStats() {
  const { t } = useTranslation();
  const characters = useCharacters();
  const ops = useFleetOps();
  const pilotRecords = useFleetPilots();
  const now = useTicker(MINUTE_MS);
  const [picked, setWhose] = useState<Whose>('mine');

  const mine = new Set(characters.map((c) => c.characterId));
  const done = (ops ?? []).filter((op) => opState(op) === 'done');
  const offered = WHOSE.filter((w) => w === 'mine' || done.some((op) => ownedBy(op, w, mine)));
  const whose = offered.includes(picked) ? picked : 'mine';
  const archived = new Set(
    [...(pilotRecords?.values() ?? [])].filter((r) => r.quietArchived).map((r) => r.pilotId)
  );
  const stats = fleetStats(
    done.filter((op) => ownedBy(op, whose, mine)),
    now,
    archived
  );

  const names = usePartyNames(
    [...stats.regulars, ...stats.goneQuiet].map((row) => row.characterId)
  );
  const nameOf = (id: number) => names.get(id);

  const seen = (row: FleetRegular) => {
    const days = Math.floor((now - row.lastSeenAt) / DAY_MS);
    return days <= 0 ? t('fleets.stats.today') : t('fleets.stats.daysAgo', { count: days });
  };
  const showRate = (rate: number | null) =>
    rate === null ? t('fleets.stats.noSignUps') : t('fleets.stats.percent', { value: rate });

  const pilotColumn: DataTableColumn<FleetRegular> = {
    id: 'pilot',
    header: t('fleets.stats.column.pilot'),
    primary: true,
    sortValue: (r) => nameOf(r.characterId)?.toLowerCase() ?? '',
    render: (r) => <PilotName characterId={r.characterId} name={nameOf(r.characterId)} />,
  };
  const rateColumn: DataTableColumn<FleetRegular> = {
    id: 'rate',
    header: t('fleets.stats.column.showRate'),
    align: 'right',
    sortValue: (r) => r.showRate ?? -1,
    render: (r) => (
      <>
        {showRate(r.showRate)}
        {r.showRate !== null && (
          <span className="sm:hidden"> {t('fleets.stats.showRateSuffix')}</span>
        )}
      </>
    ),
  };
  const lastColumn: DataTableColumn<FleetRegular> = {
    id: 'last',
    header: t('fleets.stats.column.lastSeen'),
    sortValue: (r) => r.lastSeenAt,
    render: seen,
  };
  const regularColumns: DataTableColumn<FleetRegular>[] = [
    pilotColumn,
    {
      id: 'ops30',
      header: t('fleets.stats.column.ops30'),
      align: 'right',
      cardCorner: true,
      sortValue: (r) => r.ops30,
      render: (r) => (
        <>
          {r.ops30}
          <span className="text-xs font-normal text-text-dim sm:hidden">
            {' '}
            {t('fleets.stats.opsSuffix', { count: r.ops30 })}
          </span>
        </>
      ),
    },
    {
      id: 'ops90',
      header: t('fleets.stats.column.ops90'),
      align: 'right',
      phoneHidden: true,
      sortValue: (r) => r.ops90,
      render: (r) => r.ops90,
    },
    {
      id: 'time',
      header: t('fleets.stats.column.time30'),
      align: 'right',
      stackAffix: { after: ` ${t('fleets.stats.in30')}` },
      sortValue: (r) => r.minutes30,
      render: (r) => formatDuration(r.minutes30 * 60),
    },
    rateColumn,
    { ...lastColumn, stackAffix: { before: `${t('fleets.stats.seenPrefix')} ` } },
  ];
  const quietColumns: DataTableColumn<FleetRegular>[] = [
    pilotColumn,
    {
      id: 'ops90',
      header: t('fleets.stats.column.ops90'),
      align: 'right',
      sortValue: (r) => r.ops90,
      render: (r) => (
        <>
          {r.ops90}
          <span className="sm:hidden"> {t('fleets.stats.opsIn90', { count: r.ops90 })}</span>
        </>
      ),
    },
    rateColumn,
    { ...lastColumn, cardCorner: true },
    {
      id: 'archive',
      header: t('fleets.stats.column.actions'),
      align: 'right',
      stackEdge: 'below',
      render: (r) => (
        <Button
          size="sm"
          onClick={() => void setPilotRecord(r.characterId, { quietArchived: true })}
        >
          {t('fleets.stats.archive')}
        </Button>
      ),
    },
  ];
  const bossColumns: DataTableColumn<FleetBossStat>[] = [
    {
      id: 'fc',
      header: t('fleets.stats.column.fc'),
      primary: true,
      sortValue: (r) => r.name.toLowerCase(),
      render: (r) => <PilotName characterId={r.characterId} name={r.name} />,
    },
    {
      id: 'ops',
      header: t('fleets.stats.column.opsRun'),
      align: 'right',
      cardCorner: true,
      sortValue: (r) => r.ops,
      render: (r) => (
        <>
          {r.ops}
          <span className="text-xs font-normal text-text-dim sm:hidden">
            {' '}
            {t('fleets.stats.opsSuffix', { count: r.ops })}
          </span>
        </>
      ),
    },
    {
      id: 'pilots',
      header: t('fleets.stats.column.avgPilots'),
      align: 'right',
      sortValue: (r) => r.averageFleet,
      render: (r) => (
        <>
          {r.averageFleet}
          <span className="sm:hidden">
            {' '}
            {t('fleets.stats.pilotsOnAverage', { count: r.averageFleet })}
          </span>
        </>
      ),
    },
    {
      id: 'show',
      header: t('fleets.stats.column.showRate'),
      align: 'right',
      sortValue: (r) => r.showRate ?? -1,
      render: (r) => (
        <>
          {showRate(r.showRate)}
          {r.showRate !== null && (
            <span className="sm:hidden"> {t('fleets.stats.showRateSuffix')}</span>
          )}
        </>
      ),
    },
    {
      id: 'length',
      header: t('fleets.stats.column.avgLength'),
      align: 'right',
      stackAffix: { after: ` ${t('fleets.stats.long')}` },
      sortValue: (r) => r.averageLengthMs,
      render: (r) => formatDuration(Math.floor(r.averageLengthMs / MINUTE_MS) * 60),
    },
  ];

  const regulars = usePhoneTable(regularColumns, stats.regulars, {
    columnId: 'ops30',
    direction: 'desc',
  });
  const quiet = usePhoneTable(quietColumns, stats.goneQuiet, {
    columnId: 'last',
    direction: 'desc',
  });
  const bosses = usePhoneTable(bossColumns, stats.bosses);

  return (
    <div className="mx-auto max-w-page space-y-4">
      <Link to="/fleets" className={entityLinkClassName('text-sm')}>
        {t('fleets.stats.back')}
      </Link>
      <PageHeader
        title={t('fleets.stats.title')}
        actions={
          offered.length > 1 ? (
            <SegmentedControl
              label={t('fleets.stats.whose')}
              value={whose}
              onChange={setWhose}
              options={offered.map((w) => ({ value: w, label: t(`fleets.stats.scope.${w}`) }))}
            />
          ) : undefined
        }
        actionsOwnRow
      />
      {ops === undefined ? (
        <Spinner label={t('common.loading')} showLabel />
      ) : done.length === 0 ? (
        <Panel>
          <EmptyState title={t('fleets.stats.empty')} hint={t('fleets.stats.emptyHint')} />
        </Panel>
      ) : (
        <>
          <StatCallouts
            items={[
              {
                label: t('fleets.stats.opsRun'),
                value: stats.totals.ops,
                note: t('fleets.stats.last30'),
              },
              { label: t('fleets.stats.pilotsSeen'), value: stats.totals.pilots },
              { label: t('fleets.stats.averageFleet'), value: stats.totals.averageFleet },
              { label: t('fleets.stats.goneQuiet'), value: stats.goneQuiet.length },
            ]}
          />
          {stats.regulars.length > 0 && (
            <Panel title={t('fleets.stats.regulars')} actions={regulars.picker} padded={false}>
              <DataTable
                {...regulars.table}
                label={t('fleets.stats.regulars')}
                stackLayout="dense"
                rowKey={(r) => String(r.characterId)}
              />
            </Panel>
          )}
          {(stats.goneQuiet.length > 0 || archived.size > 0) && (
            <Panel
              title={t('fleets.stats.goneQuiet')}
              meta={t('fleets.stats.goneQuietMeta')}
              metaOwnRow
              actions={quiet.picker}
              padded={false}
            >
              {stats.goneQuiet.length > 0 && (
                <DataTable
                  {...quiet.table}
                  label={t('fleets.stats.goneQuiet')}
                  stackLayout="dense"
                  rowKey={(r) => String(r.characterId)}
                />
              )}
              {archived.size > 0 && (
                <div className="border-t border-line px-3 py-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      for (const id of archived) void setPilotRecord(id, { quietArchived: false });
                    }}
                  >
                    {t('fleets.stats.restore', { count: archived.size })}
                  </Button>
                </div>
              )}
            </Panel>
          )}
          {stats.bosses.length > 0 && (
            <Panel
              title={t('fleets.stats.fcs')}
              meta={t('fleets.stats.fcsMeta')}
              actions={bosses.picker}
              padded={false}
            >
              <DataTable
                {...bosses.table}
                label={t('fleets.stats.fcs')}
                stackLayout="dense"
                rowKey={(r) => String(r.characterId)}
              />
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
