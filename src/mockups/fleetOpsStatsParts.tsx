import { formatDuration } from '@/lib/duration';
import { usePhoneSort } from './fleetSort';
import { usePhoneColumns } from './fleetPhoneColumns';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { NewComponent } from './NewComponent';
import {
  Button,
  DataTable,
  entityLinkClassName,
  PageHeader,
  Panel,
  SegmentedControl,
  type DataTableColumn,
} from '@/components/ui';
import { REGULARS, type MockRegular } from './fleetOpsFixtures';
import { PilotName, StatCallouts } from './fleetOpsSharedParts';

const seen = (days: number) => (days === 0 ? 'today' : `${days} days ago`);

const showRate = (r: MockRegular) => (r.showRate === null ? 'No sign-ups' : `${r.showRate}%`);

const pilotColumn: DataTableColumn<MockRegular> = {
  id: 'pilot',
  header: 'Pilot',
  primary: true,
  sortValue: (r) => r.name,
  render: (r) => <PilotName name={r.name} />,
};

const rateColumn: DataTableColumn<MockRegular> = {
  id: 'rate',
  header: 'Show rate',
  align: 'right',
  sortValue: (r) => r.showRate ?? -1,
  render: (r) => (
    <>
      {showRate(r)}
      {r.showRate !== null && <span className="sm:hidden"> show rate</span>}
    </>
  ),
};

const regularColumns: DataTableColumn<MockRegular>[] = [
  pilotColumn,
  {
    id: 'ops30',
    header: 'Ops, 30 days',
    align: 'right',
    cardCorner: true,
    render: (r) => (
      <>
        {r.ops30}
        <span className="text-xs font-normal text-text-dim sm:hidden"> ops</span>
      </>
    ),
    sortValue: (r) => r.ops30,
  },
  {
    id: 'ops90',
    header: 'Ops, 90 days',
    align: 'right',
    phoneHidden: true,
    render: (r) => r.ops90,
    sortValue: (r) => r.ops90,
  },
  {
    id: 'minutes',
    header: 'Time, 30 days',
    align: 'right',
    stackAffix: { after: ' in 30 days' },
    render: (r) => formatDuration(r.minutes30 * 60),
    sortValue: (r) => r.minutes30,
  },
  rateColumn,
  {
    id: 'last',
    header: 'Last seen',
    stackAffix: { before: 'seen ' },
    sortValue: (r) => -r.lastSeenDays,
    render: (r) => seen(r.lastSeenDays),
  },
];

function quietColumns(onArchive: (name: string) => void): DataTableColumn<MockRegular>[] {
  return [
    pilotColumn,
    {
      id: 'ops90',
      header: 'Ops, 90 days',
      align: 'right',
      stackAffix: { after: ' ops in 90 days' },
      sortValue: (r) => r.ops90,
      render: (r) => r.ops90,
    },
    rateColumn,
    {
      id: 'last',
      header: 'Last seen',
      cardCorner: true,
      sortValue: (r) => -r.lastSeenDays,
      render: (r) => seen(r.lastSeenDays),
    },
    {
      id: 'archive',
      header: 'Actions',
      align: 'right',
      stackEdge: 'below',
      render: (r) => (
        <Button size="sm" onClick={() => onArchive(r.name)}>
          Archive
        </Button>
      ),
    },
  ];
}

interface FcRow {
  readonly name: string;
  readonly ops: number;
  readonly pilots: number;
  readonly showUp: string;
  readonly length: string;
}

const FCS: readonly FcRow[] = [
  { name: 'Aria Voss', ops: 9, pilots: 24, showUp: '84%', length: '1h 12m' },
  { name: 'Kade Orrin', ops: 6, pilots: 61, showUp: '71%', length: '2h 05m' },
];

const fcColumns: DataTableColumn<FcRow>[] = [
  {
    id: 'fc',
    header: 'FC',
    primary: true,
    sortValue: (r) => r.name,
    render: (r) => <PilotName name={r.name} />,
  },
  {
    id: 'ops',
    sortValue: (r) => r.ops,
    header: 'Ops run',
    align: 'right',
    cardCorner: true,
    render: (r) => (
      <>
        {r.ops}
        <span className="text-xs font-normal text-text-dim sm:hidden"> ops</span>
      </>
    ),
  },
  {
    id: 'pilots',
    sortValue: (r) => r.pilots,
    header: 'Avg pilots',
    align: 'right',
    stackAffix: { after: ' pilots on average' },
    render: (r) => r.pilots,
  },
  {
    id: 'show',
    sortValue: (r) => r.showUp,
    header: 'Show rate',
    align: 'right',
    stackAffix: { after: ' showed up' },
    render: (r) => r.showUp,
  },
  {
    id: 'length',
    sortValue: (r) => r.length,
    header: 'Avg length',
    align: 'right',
    stackAffix: { after: ' long' },
    render: (r) => r.length,
  },
];

export function FleetOpsStats() {
  const [archived, setArchived] = useState<ReadonlySet<string>>(new Set(['Sol Imari']));
  const regulars = usePhoneColumns(regularColumns);
  const quiet = REGULARS.filter((r) => r.ops30 === 0 && !archived.has(r.name));
  const activeRows = REGULARS.filter((r) => r.ops30 > 0);
  const regularSort = usePhoneSort(regulars, activeRows, { columnId: 'ops30', direction: 'desc' });
  const quietShown = quietColumns((name) => setArchived(new Set([...archived, name])));
  const quietSort = usePhoneSort(quietShown, quiet, { columnId: 'last', direction: 'desc' });
  const fcSort = usePhoneSort(fcColumns, FCS);
  return (
    <div className="mx-auto max-w-page space-y-4 px-4 pt-4 pb-8">
      <Link to="/fleets" className={entityLinkClassName('text-sm')}>
        ‹ Fleets
      </Link>
      <PageHeader
        title="Fleet stats"
        actions={
          <SegmentedControl
            label="Whose ops"
            value="corp"
            onChange={() => {}}
            options={[
              { value: 'mine', label: 'Mine' },
              { value: 'corp', label: 'Corp' },
              { value: 'alliance', label: 'Alliance' },
              { value: 'community', label: 'Community' },
            ]}
          />
        }
      />
      <StatCallouts
        items={[
          { label: 'Ops run', value: '15', note: 'last 30 days' },
          { label: 'Pilots seen', value: '58' },
          { label: 'Average fleet', value: '27' },
          { label: 'Gone quiet', value: String(quiet.length) },
        ]}
      />
      <Panel title="Regulars" actions={regularSort.picker} padded={false}>
        <DataTable
          {...regularSort.table}
          label="Regulars"
          stackLayout="dense"
          columns={regulars}
          rows={activeRows}
          rowKey={(r) => r.name}
        />
      </Panel>
      <Panel
        title="Gone quiet"
        meta="Seen in the last 90 days, not in the last 30"
        metaOwnRow
        actions={quietSort.picker}
        padded={false}
      >
        <NewComponent name="GoneQuietList">
          <DataTable
            {...quietSort.table}
            label="Gone quiet"
            stackLayout="dense"
            columns={quietShown}
            rows={quiet}
            rowKey={(r) => r.name}
          />
          {archived.size > 0 && (
            <div className="border-t border-line px-3 py-2">
              <Button size="sm" onClick={() => setArchived(new Set())}>
                Restore {archived.size} archived
              </Button>
            </div>
          )}
        </NewComponent>
      </Panel>
      <Panel title="FCs" actions={fcSort.picker} padded={false}>
        <DataTable
          {...fcSort.table}
          label="FC stats"
          stackLayout="dense"
          columns={fcColumns}
          rows={FCS}
          rowKey={(r) => r.name}
        />
      </Panel>
    </div>
  );
}
