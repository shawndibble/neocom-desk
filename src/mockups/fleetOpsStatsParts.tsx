import { usePhoneColumns } from './fleetPhoneColumns';
import { Link } from 'react-router-dom';
import {
  DataTable,
  entityLinkClassName,
  PageHeader,
  Panel,
  ProgressBar,
  SegmentedControl,
  StatChip,
  StatChips,
  type DataTableColumn,
} from '@/components/ui';
import { NewComponent } from './NewComponent';
import { REGULARS, type FleetRole, type MockRegular } from './fleetOpsFixtures';
import { PilotName } from './fleetOpsSharedParts';

const regularColumns: DataTableColumn<MockRegular>[] = [
  { id: 'pilot', header: 'Pilot', primary: true, render: (r) => <PilotName name={r.name} /> },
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
    render: (r) => `${Math.floor(r.minutes30 / 60)}h ${r.minutes30 % 60}m`,
    sortValue: (r) => r.minutes30,
  },
  { id: 'last', header: 'Last seen', stackAffix: { before: 'seen ' }, render: (r) => r.lastSeen },
];

const quietColumns: DataTableColumn<MockRegular>[] = regularColumns
  .filter((c) => c.id !== 'ops30' && c.id !== 'minutes')
  .map((c) =>
    c.id === 'ops90' ? { ...c, phoneHidden: false, stackAffix: { after: ' ops in 90 days' } } : c
  );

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
  { id: 'fc', header: 'FC', primary: true, render: (r) => <PilotName name={r.name} /> },
  {
    id: 'ops',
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
    header: 'Avg pilots',
    align: 'right',
    stackAffix: { after: ' pilots on average' },
    render: (r) => r.pilots,
  },
  {
    id: 'show',
    header: 'Show rate',
    align: 'right',
    stackAffix: { after: ' showed up' },
    render: (r) => r.showUp,
  },
  {
    id: 'length',
    header: 'Avg length',
    align: 'right',
    stackAffix: { after: ' long' },
    render: (r) => r.length,
  },
];

const COVERAGE: readonly { role: FleetRole; pilots: number; need: number }[] = [
  { role: 'DPS', pilots: 38, need: 25 },
  { role: 'Logistics', pilots: 5, need: 6 },
  { role: 'Boosts', pilots: 1, need: 2 },
  { role: 'Tackle', pilots: 9, need: 3 },
  { role: 'Scout', pilots: 2, need: 2 },
];

function coverageGap(pilots: number, need: number) {
  if (pilots === need) return 'met';
  return pilots > need ? `${pilots - need} over` : `${need - pilots} short`;
}

export function FleetOpsStats() {
  const regulars = usePhoneColumns(regularColumns);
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
            ]}
          />
        }
      />
      <Panel title="Last 30 days">
        <StatChips>
          <StatChip label="Ops run" value="15" emphasis />
          <StatChip label="Pilots seen" value="58" />
          <StatChip label="Average fleet" value="27" />
          <StatChip label="Gone quiet" value="7" tone="warning" />
        </StatChips>
      </Panel>
      <Panel title="Regulars" padded={false}>
        <DataTable
          label="Regulars"
          stackLayout="dense"
          columns={regulars}
          rows={REGULARS.filter((r) => r.ops30 > 0)}
          rowKey={(r) => r.name}
          defaultSort={{ columnId: 'ops30', direction: 'desc' }}
        />
      </Panel>
      <Panel title="Gone quiet" meta="Not seen in 30 days, sample shown" padded={false}>
        <DataTable
          label="Gone quiet"
          stackLayout="dense"
          columns={quietColumns}
          rows={REGULARS.filter((r) => r.ops30 === 0)}
          rowKey={(r) => r.name}
        />
      </Panel>
      <Panel title="FCs" padded={false}>
        <DataTable
          label="FC stats"
          stackLayout="dense"
          columns={fcColumns}
          rows={FCS}
          rowKey={(r) => r.name}
        />
      </Panel>
      <Panel title="Roles flown" meta="against a usual fleet">
        <NewComponent name="RoleCoverage">
          <ul className="space-y-3 text-sm">
            {COVERAGE.map((c) => (
              <li
                key={c.role}
                className="grid max-w-xl grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-3"
              >
                <span>{c.role}</span>
                <ProgressBar
                  label={`${c.role} coverage`}
                  value={c.pilots}
                  max={c.need}
                  tone={c.pilots >= c.need ? 'success' : 'warning'}
                  decorative
                />
                <span className="min-w-28 text-right tabular-nums text-text-dim">
                  {c.pilots} of {c.need}, {coverageGap(c.pilots, c.need)}
                </span>
              </li>
            ))}
          </ul>
        </NewComponent>
      </Panel>
    </div>
  );
}
