import { useIsPhone } from '@/lib/useIsPhone';
import { usePhoneColumns } from './fleetPhoneColumns';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Button,
  buttonClassName,
  DataTable,
  DropdownMenuItem,
  HeaderMoreMenu,
  EmptyState,
  entityLinkClassName,
  FilterChip,
  MenuItem,
  MenuSeparator,
  PageHeader,
  Panel,
  RowActionsMenu,
  Tabs,
  TabPanel,
  useTabsId,
  type DataTableColumn,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import {
  CharacterFilterControl,
  type CharacterScopeChoice,
} from '@/features/character/CharacterFilterControl';
import { OPS, VIEWER, type MockOp, type OpAudience } from './fleetOpsFixtures';
import { StatePill } from './fleetOpsSharedParts';
import { NewComponent } from './NewComponent';
import { usePhoneSort } from './fleetSort';

export type ListTab = 'upcoming' | 'live' | 'past';

const AUDIENCES: readonly { id: OpAudience; label: string }[] = [
  { id: 'me', label: 'Private' },
  { id: 'community', label: 'Community' },
  { id: 'corp', label: 'Corp' },
  { id: 'alliance', label: 'Alliance' },
  { id: 'link', label: 'Public link' },
];

const TAB_STATES: Record<ListTab, readonly MockOp['state'][]> = {
  upcoming: ['planned'],
  live: ['live'],
  past: ['done', 'cancelled'],
};

const PAST_OPS: readonly MockOp[] = [
  ...OPS,
  {
    ...OPS[1]!,
    id: 'op-6',
    title: 'Saturday ice belt',
    state: 'cancelled',
    startsAt: 'Sat 28 Nov 16:00 EVE',
    signedUp: 3,
    attended: 0,
  },
];

interface PayoutRow {
  readonly id: string;
  readonly name: string;
  readonly op: MockOp;
  readonly share: string;
  readonly status: string;
  readonly paid: boolean;
}

const PAYOUT_ROWS: readonly PayoutRow[] = [
  {
    id: 'pay-1',
    name: 'Home defence loot split',
    op: OPS[0]!,
    share: '412.6M ISK to split',
    status: '24 of 31 paid',
    paid: false,
  },
  {
    id: 'pay-2',
    name: 'Ice belt ore',
    op: PAST_OPS.find((op) => op.state === 'done')!,
    share: 'Your share 38.2M ISK',
    status: 'You are paid',
    paid: true,
  },
];

const hrefFor = (op: MockOp) => `/fleets/${op.id}`;

const COUNT_HEADER: Record<ListTab, string> = {
  upcoming: 'Signed up',
  live: 'In fleet',
  past: 'Attended',
};

const countFor = (tab: ListTab, op: MockOp) => (tab === 'upcoming' ? op.signedUp : op.attended);

function columns(tab: ListTab, phone: boolean): DataTableColumn<MockOp>[] {
  return [
    {
      id: 'title',
      header: 'Fleet op',
      primary: true,
      sortValue: (op) => op.title,
      render: (op) => (
        <span className="inline-flex flex-wrap items-center gap-2">
          <Link to={hrefFor(op)} className={entityLinkClassName('font-semibold')}>
            {op.title}
          </Link>
          {op.state !== 'planned' && <StatePill state={op.state} />}
        </span>
      ),
    },
    {
      id: 'start',
      header: 'Starts',
      sortValue: (op) => OPS.findIndex((o) => o.id === op.id),
      render: (op) => op.startsAt,
    },
    {
      id: 'audience',
      header: 'Audience',
      sortValue: (op) => op.audienceName,
      render: (op) => (phone ? op.audienceName : <Pill>{op.audienceName}</Pill>),
    },
    {
      id: 'fc',
      header: 'Run by',
      phoneHidden: true,
      sortValue: (op) => op.creator,
      render: (op) => op.creator,
    },
    {
      id: 'doctrine',
      header: 'Doctrine',
      phoneHidden: true,
      sortValue: (op) => op.doctrine ?? '',
      render: (op) => op.doctrine ?? 'Any ship',
    },
    {
      id: 'count',
      header: COUNT_HEADER[tab],
      align: 'right',
      stackAffix: { after: tab === 'upcoming' ? ' signed up' : ' in fleet' },
      render: (op) => countFor(tab, op),
      sortValue: (op) => countFor(tab, op),
    },
    ...(tab === 'live'
      ? [
          {
            id: 'waiting',
            header: 'Waiting',
            align: 'right' as const,
            stackAffix: { after: ' waiting' },
            sortValue: (op: MockOp) => op.waiting,
            render: (op: MockOp) => op.waiting,
          },
        ]
      : []),
  ];
}

export function FleetOpsList({
  initialTab = 'upcoming',
  empty = false,
  initialAudiences = [],
}: {
  initialTab?: ListTab;
  empty?: boolean;
  initialAudiences?: readonly OpAudience[];
}) {
  const tabsId = useTabsId();
  const navigate = useNavigate();
  const [tab, setTab] = useState<ListTab>(initialTab);
  const [audiences, setAudiences] = useState<readonly OpAudience[]>(initialAudiences);
  const inTab = (id: ListTab) =>
    empty ? [] : PAST_OPS.filter((op) => TAB_STATES[id].includes(op.state));
  const tabs = (
    [
      { id: 'upcoming', label: 'Upcoming', count: inTab('upcoming').length },
      { id: 'live', label: 'Live', count: inTab('live').length },
      { id: 'past', label: 'Past' },
    ] as const
  ).filter(({ id }) => inTab(id).length > 0);
  const hasHistory = inTab('past').length > 0;
  const rows = inTab(tab).filter((op) => audiences.length === 0 || audiences.includes(op.audience));
  const phone = useIsPhone();
  const [scope, setScope] = useState<CharacterScopeChoice>('all');
  const hasPayouts = !empty && PAYOUT_ROWS.length > 0;
  const shownColumns = usePhoneColumns(columns(tab, phone));
  const { table, picker } = usePhoneSort(shownColumns, rows);
  const toggle = (id: OpAudience) =>
    setAudiences((current) =>
      current.includes(id) ? current.filter((a) => a !== id) : [...current, id]
    );

  return (
    <div className="mx-auto max-w-page space-y-4 px-4 pt-4 pb-8">
      <PageHeader
        title="Fleets"
        scope={
          <CharacterFilterControl
            activeCharacterId={2112000001}
            value={scope}
            onChange={setScope}
            characterCount={3}
            corporation
          />
        }
        actions={
          phone ? (
            <>
              <Button size="sm" variant="primary">
                New
              </Button>
              <HeaderMoreMenu>
                {hasPayouts && (
                  <DropdownMenuItem onSelect={() => void navigate('/fleets/payouts')}>
                    Payouts
                  </DropdownMenuItem>
                )}
                {hasHistory && (
                  <DropdownMenuItem onSelect={() => void navigate('/fleets/stats')}>
                    Fleet stats
                  </DropdownMenuItem>
                )}
              </HeaderMoreMenu>
            </>
          ) : (
            <>
              {hasPayouts && (
                <Link to="/fleets/payouts" className={buttonClassName({})}>
                  Payouts
                </Link>
              )}
              {hasHistory && (
                <Link to="/fleets/stats" className={buttonClassName({})}>
                  Fleet stats
                </Link>
              )}
              <Button variant="primary">New fleet op</Button>
            </>
          )
        }
      />
      {tabs.length > 0 && (
        <Tabs
          tabsId={tabsId}
          label="Fleet ops by time"
          value={tab}
          onChange={(id) => setTab(id as ListTab)}
          tabs={[...tabs]}
        />
      )}
      <TabPanel tabsId={tabsId} tabId={tab} className="space-y-3">
        {!empty && (
          <div role="group" aria-label="Audience" className="flex flex-wrap gap-2">
            {AUDIENCES.map(({ id, label }) => (
              <FilterChip
                key={id}
                label={label}
                selected={audiences.includes(id)}
                onToggle={() => toggle(id)}
              />
            ))}
            {rows.length > 1 && picker}
          </div>
        )}
        {rows.length === 0 ? (
          <Panel>
            {empty ? (
              <EmptyState
                title="No fleet ops yet"
                hint="Plan one for yourself, your corp, your alliance, a Community or anyone with a link. Ops shared with you show up here too."
              />
            ) : (
              <EmptyState
                title="Nothing matches this audience"
                action={<Button onClick={() => setAudiences([])}>Clear filter</Button>}
              />
            )}
          </Panel>
        ) : (
          <Panel padded={false}>
            <DataTable
              {...table}
              label="Fleet ops"
              stackLayout="dense"
              columns={shownColumns}
              rows={rows}
              rowKey={(op) => op.id}
              rowHref={hrefFor}
              onRowClick={(op) => void navigate(hrefFor(op))}
              rowMoreActions
              rowContextMenu={(op, tr) => (
                <RowActionsMenu
                  name={op.title}
                  modal={false}
                  items={
                    <>
                      {op.creator === VIEWER && <MenuItem>Edit</MenuItem>}
                      <MenuItem>Duplicate</MenuItem>
                      <MenuItem>Copy link</MenuItem>
                      {op.creator === VIEWER && (op.state === 'planned' || op.state === 'live') && (
                        <>
                          <MenuSeparator />
                          <MenuItem className="text-danger">Cancel op</MenuItem>
                        </>
                      )}
                    </>
                  }
                >
                  {tr}
                </RowActionsMenu>
              )}
            />
          </Panel>
        )}
      </TabPanel>
    </div>
  );
}

const payoutColumns: DataTableColumn<PayoutRow>[] = [
  {
    id: 'payout',
    header: 'Payout',
    primary: true,
    sortValue: (p) => p.name,
    render: (p) => <span className="font-medium text-accent">{p.name}</span>,
  },
  { id: 'op', header: 'Fleet op', sortValue: (p) => p.op.title, render: (p) => p.op.title },
  { id: 'share', header: 'Amount', sortValue: (p) => p.share, render: (p) => p.share },
  {
    id: 'status',
    header: 'Status',
    align: 'right',
    cardCorner: true,
    sortValue: (p) => p.status,
    render: (p) => <Pill tone={p.paid ? 'success' : 'warning'}>{p.status}</Pill>,
  },
];

export function FleetPayoutsPage() {
  const { table, picker } = usePhoneSort(payoutColumns, PAYOUT_ROWS);
  return (
    <div className="mx-auto max-w-page space-y-4 px-4 pt-4 pb-8">
      <Link to="/fleets" className={entityLinkClassName('text-sm')}>
        ‹ Fleets
      </Link>
      <PageHeader
        title="Fleet payouts"
        actions={
          <>
            {picker}
            <Button>New payout</Button>
          </>
        }
      />
      <Panel padded={false}>
        <NewComponent name="FleetPayoutsPage">
          <DataTable
            {...table}
            label="Fleet payouts"
            stackLayout="dense"
            columns={payoutColumns}
            rows={PAYOUT_ROWS}
            rowKey={(p) => p.id}
            onRowClick={() => undefined}
          />
        </NewComponent>
      </Panel>
    </div>
  );
}
