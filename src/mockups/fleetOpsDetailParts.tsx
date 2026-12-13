import { usePhoneColumns } from './fleetPhoneColumns';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  DataTable,
  DropdownMenuItem,
  DropdownMenuSeparator,
  entityLinkClassName,
  HeaderMoreMenu,
  IconButton,
  plainTextActionClassName,
  FilterBar,
  FilterField,
  CheckboxSelect,
  SearchInput,
  MenuItem,
  MenuSeparator,
  PageHeader,
  Panel,
  ProgressBar,
  ReauthBanner,
  RowActionsMenu,
  Tabs,
  TabPanel,
  Tooltip,
  useTabsId,
  ValueList,
  ValueRow,
  type DataTableColumn,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { Pill } from '@/components/ui/Pill';
import { useIsPhone } from '@/lib/useIsPhone';
import { MINUTE_MS } from '@/lib/age';
import { toggleInSet } from '@/lib/sets';
import { eveTimeOfDay } from '@/lib/eveTime';
import { NewComponent } from './NewComponent';
import {
  DOCTRINE_FITS,
  DOCTRINE_HULLS,
  FILTERS_FROM_ROWS,
  fitCheckFor,
  OPS,
  PILOTS,
  VIEWER,
  type MockOp,
  type MockPilot,
} from './fleetOpsFixtures';
import {
  INTERVALS,
  NOT_SEEN_PILOTS,
  PAYOUTS,
  SIGN_UPS,
  WALK_INS,
  SRP_CLAIMS,
  type MockSignUp,
} from './fleetOpsDetailFixtures';
import {
  PilotName,
  ShipName,
  StatCallouts,
  StatePill,
  TrackingStatusChip,
  type Tracking,
} from './fleetOpsSharedParts';
import { WaitlistBoard, type WaitlistVariant } from './fleetOpsWaitlistParts';
import { DoctrineMark, FitDetail, FlyPill, PilotStanding, SkillCheck } from './fleetOpsFitParts';
import { useFitSearch } from './fleetFitSearch';
import { usePhoneSort } from './fleetSort';

export type DetailTab = 'overview' | 'signups' | 'attendance' | 'summary';

const LIVE = OPS[0]!;
const ENDED: MockOp = { ...OPS[0]!, state: 'done' };

function DoctrinePanel() {
  const { shown, search } = useFitSearch(DOCTRINE_FITS);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Panel title="Doctrine ships" meta="Ferox Railguns" padded={false}>
      <NewComponent name="DoctrineShipList">
        {search && <div className="px-3 py-2">{search}</div>}
        <ul className="divide-y divide-line">
          {shown.map((fit) => (
            <li key={fit.id} className="space-y-2 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-0 flex-1">
                  <ShipName typeId={fit.typeId} name={fit.hull} />
                  <span className="block text-xs text-text-dim">
                    {fit.name} · {fit.role}
                  </span>
                </span>
                <FlyPill fit={fit} />
                <Button
                  size="sm"
                  aria-expanded={open === fit.id}
                  onClick={() => setOpen(open === fit.id ? null : fit.id)}
                >
                  {open === fit.id ? 'Hide fit' : 'View fit'}
                </Button>
              </div>
              {open === fit.id && <FitDetail fit={fit} />}
            </li>
          ))}
        </ul>
      </NewComponent>
    </Panel>
  );
}

function Overview({ op, canXUp }: { op: MockOp; canXUp: boolean }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Panel title="Briefing">
          <p className="text-sm">{op.description}</p>
        </Panel>
        <Panel title="Details">
          <ValueList>
            <ValueRow label="Starts" value={op.startsAt} />
            <ValueRow label="Form up" value={op.formUp} />
            <ValueRow label="Type" value="Combat" />
            {op.creator === op.boss ? (
              <ValueRow
                label="Run by (fleet boss)"
                value={<PilotName name={op.creator} portrait={false} />}
              />
            ) : (
              <>
                <ValueRow label="Run by" value={<PilotName name={op.creator} portrait={false} />} />
                <ValueRow
                  label="Fleet boss"
                  value={<PilotName name={op.boss} portrait={false} />}
                />
              </>
            )}
            <ValueRow label="Who can see it" value={op.audienceName} />
            <ValueRow
              label="In-game calendar"
              value={
                <Link to="/calendar" className={entityLinkClassName()}>
                  Home defence CTA
                </Link>
              }
            />
          </ValueList>
        </Panel>
        <DoctrinePanel />
      </div>
      <div className="order-first space-y-4 lg:order-none">
        <Panel title="You">
          {op.state === 'done' ? (
            <p className="text-sm text-text-dim">You were in this fleet for 1h 14m.</p>
          ) : (
            <div className="space-y-3 text-sm">
              <p>{op.boss === VIEWER ? 'You are fleet boss. ' : ''}Signed up as DPS in a Ferox.</p>
              <div className="flex flex-wrap gap-2">
                {canXUp && <Button variant="primary">x-up for an invite</Button>}
                <Button>Change sign-up</Button>
              </div>
            </div>
          )}
        </Panel>
        <Panel title="Roles">
          <ul className="space-y-2 text-sm">
            {DOCTRINE_HULLS.map((h) => (
              <li key={h.hull} className="space-y-1">
                <span className="flex justify-between gap-2">
                  <span>{h.role}</span>
                  <span className="tabular-nums text-text-dim">
                    {h.have} of {h.want}
                  </span>
                </span>
                <ProgressBar
                  label={`${h.role} filled`}
                  value={h.have}
                  max={h.want}
                  tone={h.have >= h.want ? 'success' : 'warning'}
                />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function signUpColumns(
  phone: boolean,
  state: 'planned' | 'live' | 'done'
): DataTableColumn<MockSignUp>[] {
  const mark = (s: MockSignUp) => (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <DoctrineMark ship={s.ship} match={fitCheckFor(s.name).doctrine} />
      {phone && <SkillCheck result={fitCheckFor(s.name).skills} />}
    </span>
  );
  return [
    {
      id: 'pilot',
      header: 'Pilot',
      primary: true,
      sortValue: (s) => s.name,
      render: (s) => (
        <PilotName
          name={s.name}
          mark={<PilotStanding name={s.name} />}
          detail={
            phone ? (
              <>
                {s.role} · <ShipName typeId={s.shipTypeId} name={s.ship} />
                {mark(s)}
              </>
            ) : undefined
          }
        />
      ),
    },
    {
      id: 'role',
      header: 'Role',
      phoneHidden: true,
      render: (s) => s.role,
      sortValue: (s) => s.role,
    },
    {
      id: 'ship',
      header: 'Ship',
      phoneHidden: true,
      sortValue: (s) => s.ship,
      render: (s) => (
        <span className="inline-flex items-center gap-1.5">
          <ShipName typeId={s.shipTypeId} name={s.ship} />
          {mark(s)}
        </span>
      ),
    },
    ...(state === 'planned'
      ? []
      : [
          {
            id: 'present',
            header: state === 'live' ? 'In fleet' : 'Came',
            cardCorner: true,
            sortValue: (s: MockSignUp) => (s.inFleet ? 1 : 0),
            render: (s: MockSignUp) =>
              s.inFleet ? (
                <Pill tone="success">{state === 'live' ? 'In fleet' : 'Came'}</Pill>
              ) : (
                <Pill>{state === 'live' ? 'Not yet' : 'No show'}</Pill>
              ),
          },
        ]),
    {
      id: 'fit',
      header: 'Fit check',
      phoneHidden: true,
      sortValue: (s) => fitCheckFor(s.name).skills.state,
      render: (s) => <SkillCheck result={fitCheckFor(s.name).skills} />,
    },
    {
      id: 'answer',
      header: 'Answer',
      phoneHidden: true,
      sortValue: (s) => s.answer,
      render: (s) => (
        <Pill tone={s.answer === 'coming' ? 'success' : 'neutral'}>
          {s.answer === 'coming' ? 'Coming' : 'Maybe'}
        </Pill>
      ),
    },
    {
      id: 'when',
      header: 'Signed up',
      phoneHidden: true,
      sortValue: (s) => s.order,
      render: (s) => s.when,
    },
  ];
}

const ROLE_FILTERS = ['DPS', 'Logistics', 'Boosts', 'Tackle', 'Scout'] as const;

interface RosterFilter {
  readonly roles: ReadonlySet<string>;
}

const NO_ROLES: RosterFilter = { roles: new Set() };

function useRosterFilter<T extends { name: string }>(
  rows: readonly T[],
  roleOf: (row: T) => string
) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RosterFilter>(NO_ROLES);
  const shown = rows.filter(
    (row) =>
      row.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter.roles.size === 0 || filter.roles.has(roleOf(row)))
  );
  const bar = (trailing: ReactNode) => (
    <div className="px-3 py-2">
      <FilterBar
        value={filter}
        onChange={setFilter}
        resultCount={shown.length}
        trailing={trailing}
        search={
          <SearchInput
            aria-label="Search pilots"
            placeholder="Search pilots"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        }
        active={
          filter.roles.size === 0
            ? []
            : [{ label: 'Role', value: [...filter.roles].join(', '), clear: () => NO_ROLES }]
        }
      >
        {(draft, setDraft) => (
          <FilterField label="Role">
            <CheckboxSelect
              label="Role"
              noneLabel="Any role"
              options={ROLE_FILTERS.map((role) => ({ value: role, label: role }))}
              selected={draft.roles}
              onToggle={(role) => setDraft({ roles: toggleInSet(draft.roles, role) })}
            />
          </FilterField>
        )}
      </FilterBar>
    </div>
  );
  return { shown, bar };
}

function SignUps({
  total,
  waitlist,
  canInvite,
  showWaitlist,
  state,
}: {
  total: number;
  waitlist: WaitlistVariant;
  canInvite: boolean;
  showWaitlist: boolean;
  state: 'planned' | 'live' | 'done';
}) {
  const phone = useIsPhone();
  const columns = usePhoneColumns(signUpColumns(phone, state));
  const { shown, bar } = useRosterFilter(SIGN_UPS, (s) => s.role);
  const { table, picker } = usePhoneSort(columns, shown);
  const present = { planned: '', live: '19 in fleet, ', done: '21 came, ' }[state];
  return (
    <div className="space-y-4">
      <Panel
        title="Sign-ups"
        meta={`${total} pilots, ${present}sample shown`}
        actions={total > FILTERS_FROM_ROWS ? undefined : picker}
        padded={false}
      >
        {total > FILTERS_FROM_ROWS && bar(picker)}
        <DataTable
          {...table}
          label="Sign-ups"
          stackLayout="dense"
          groupBy={{
            key: (s) => s.answer,
            minSize: 1,
            defaultExpanded: () => true,
            renderHeader: (rows) => (
              <span className="text-xs font-semibold uppercase">
                {rows[0]?.answer === 'coming' ? 'Coming' : 'Maybe'} · {rows.length}
              </span>
            ),
          }}
          columns={columns}
          rows={shown}
          rowKey={(s) => s.name}
          rowMoreActions
          rowContextMenu={(s, tr) => (
            <RowActionsMenu
              name={s.name}
              modal={false}
              linksKeepBrowserMenu
              items={
                <>
                  <MenuItem>View fit</MenuItem>
                  <MenuItem>Public checks</MenuItem>
                  <MenuItem>Standing and note…</MenuItem>
                  <MenuItem>Change role</MenuItem>
                  <MenuSeparator />
                  <MenuItem className="text-danger">Remove sign-up</MenuItem>
                </>
              }
            >
              {tr}
            </RowActionsMenu>
          )}
        />
      </Panel>
      {showWaitlist && <WaitlistBoard variant={waitlist} canInvite={canInvite} />}
    </div>
  );
}

const OP_START = Date.UTC(2026, 11, 12, 19, 0);
const OP_MINUTES = 74;

const clockAt = (percent: number) =>
  eveTimeOfDay(OP_START + Math.round((percent / 100) * OP_MINUTES) * MINUTE_MS);

function Timeline({ name }: { name: string }) {
  const intervals = INTERVALS[name] ?? [];
  const times = `${intervals.map((i) => `${clockAt(i.from)} to ${clockAt(i.to)}`).join(', ')} EVE`;
  return (
    <Tooltip content={times}>
      <span
        role="img"
        aria-label={`${name}: in fleet ${times}`}
        className="relative block h-2 w-40 rounded-xs bg-panel-2 max-sm:w-full"
      >
        {intervals.map((i) => (
          <span
            key={i.from}
            className="absolute inset-y-0 rounded-xs bg-accent"
            style={{ left: `${i.from}%`, width: `${i.to - i.from}%` }}
          />
        ))}
      </span>
    </Tooltip>
  );
}

function attendanceColumns(live: boolean): DataTableColumn<MockPilot>[] {
  return [
    {
      id: 'pilot',
      header: 'Pilot',
      primary: true,
      sortValue: (p) => p.name,
      render: (p) => (
        <PilotName
          name={p.name}
          mark={
            <>
              <PilotStanding name={p.name} />
              {WALK_INS.has(p.name) && <Pill>No sign-up</Pill>}
            </>
          }
        />
      ),
    },
    {
      id: 'ship',
      header: 'Ship',
      sortValue: (p) => p.ship,
      render: (p) => <ShipName typeId={p.shipTypeId} name={p.ship} />,
    },
    {
      id: 'system',
      header: live ? 'System' : 'Last system',
      sortValue: (p) => p.system,
      render: (p) => p.system,
    },
    {
      id: 'minutes',
      header: 'Time',
      align: 'right',
      cardCorner: true,
      render: (p) => `${p.minutes}m`,
      sortValue: (p) => p.minutes,
    },
    {
      id: 'timeline',
      header: '19:00 to 20:14',
      stackEdge: 'below',
      sortValue: (p) => INTERVALS[p.name]?.[0]?.from ?? 0,
      render: (p) => <Timeline name={p.name} />,
    },
    {
      id: 'doctrine',
      header: 'Doctrine',
      sortValue: (p) => p.doctrine,
      render: (p) =>
        p.doctrine === 'ok' ? (
          <span data-dense-omit="">
            <Pill tone="success">On doctrine</Pill>
          </span>
        ) : p.doctrine === 'off' ? (
          <Pill tone="warning">Off doctrine</Pill>
        ) : (
          <Pill>Not listed</Pill>
        ),
    },
  ];
}

function ServerCopyNote({ className }: { className: string }) {
  return (
    <p className={`${className} text-xs text-text-dim`}>
      Saved on this device for 1 year. Our server copy is deleted on 11 Jan.
    </p>
  );
}

function Attendance({ live, member }: { live: boolean; member: boolean }) {
  const { shown, bar } = useRosterFilter(PILOTS, (p) => p.role);
  const columns = attendanceColumns(live);
  const { table, picker } = usePhoneSort(columns, shown, {
    columnId: 'minutes',
    direction: 'desc',
  });
  return (
    <Panel
      title={live ? 'In fleet now' : 'Attendance'}
      meta={
        live
          ? member
            ? '31 pilots, everyone in this fleet can see the list'
            : '31 pilots, sample shown'
          : '31 pilots over 1h 14m, sample shown'
      }
      padded={false}
    >
      {!live && <ServerCopyNote className="px-3 py-2" />}
      {31 > FILTERS_FROM_ROWS && bar(picker)}
      <NewComponent name="AttendanceTimeline">
        <DataTable
          {...table}
          label="Attendance"
          stackLayout="dense"
          columns={columns}
          rows={shown}
          rowKey={(p) => p.id}
        />
      </NewComponent>
    </Panel>
  );
}

function Summary() {
  return (
    <div className="space-y-4">
      <StatCallouts
        items={[
          { label: 'Pilots', value: '31' },
          { label: 'Turned out', value: '21', note: 'of 24 signed up' },
          { label: 'Walk-ins', value: '10', note: 'no sign-up' },
          { label: 'Length', value: '1h 14m' },
        ]}
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <ServerCopyNote className="mr-auto w-full sm:w-auto" />
        <Button variant="primary">Split payout</Button>
        <IconButton icon={<Icon.CopyToClipboard />} label="Copy report" />
        <IconButton icon={<Icon.Download />} label="Download" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Fleet payouts">
          <ul className="space-y-2 text-sm">
            {PAYOUTS.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2">
                <Link to="/fleets/payouts" className={entityLinkClassName()}>
                  {p.name}
                </Link>
                <span className="tabular-nums text-text-dim">
                  {p.isk} · {p.status}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="SRP claims">
          <ul className="divide-y divide-line text-sm">
            {SRP_CLAIMS.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
              >
                <span className="inline-flex flex-wrap items-center gap-x-3">
                  <PilotName name={c.pilot} portrait={false} />
                  <ShipName typeId={c.shipTypeId} name={c.ship} />
                </span>
                <span className="flex items-center gap-2">
                  <Link
                    to={`/corp/srp/queue?claim=${c.id}`}
                    aria-label={`Open SRP claim of ${c.isk} for ${c.pilot}`}
                    className={entityLinkClassName('tabular-nums')}
                  >
                    {c.isk}
                  </Link>
                  <Pill tone={c.status === 'Paid' ? 'success' : 'warning'}>{c.status}</Pill>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Hulls against doctrine">
          <ValueList>
            {DOCTRINE_HULLS.map((h) => (
              <ValueRow
                key={h.hull}
                label={h.hull}
                note={h.role}
                value={`${h.have} of ${h.want}`}
                tone={h.have >= h.want ? 'success' : 'warning'}
              />
            ))}
          </ValueList>
        </Panel>
        <Panel title="Signed up but not seen">
          <ul className="space-y-2 text-sm">
            {NOT_SEEN_PILOTS.map(({ name }) => (
              <li key={name}>
                <PilotName name={name} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function ServerTrackingSwitch() {
  return (
    <NewComponent name="ServerTrackingSwitch">
      <span className="inline-flex items-center gap-1">
        <button type="button" className={plainTextActionClassName('py-1')}>
          Use server tracking
        </button>
        <IconButton
          size="sm"
          variant="plain"
          openOnTap
          icon={<Icon.Info />}
          label="What server tracking does"
          tooltip="Our server reads your fleet until the op ends, so you can close the app. It asks for one more EVE permission: a fleet-read sign-in our server holds until then."
        />
      </span>
    </NewComponent>
  );
}

export function FleetOpDetail({
  initialTab = 'overview',
  ended = false,
  tracking = 'running',
  notBoss = false,
  needsRead = false,
  waitlist = 'board',
  noWaitlist = false,
}: {
  initialTab?: DetailTab;
  ended?: boolean;
  tracking?: Tracking;
  notBoss?: boolean;
  needsRead?: boolean;
  waitlist?: WaitlistVariant;
  noWaitlist?: boolean;
}) {
  const tabsId = useTabsId();
  const [tab, setTab] = useState<DetailTab>(initialTab);
  const op = ended ? ENDED : LIVE;
  const boss = notBoss || tracking === 'paused-boss' ? 'Kade Orrin' : op.boss;
  const isBoss = boss === VIEWER;
  const showWaitlist = !ended && !noWaitlist;
  const panels: Record<DetailTab, ReactNode> = {
    overview: <Overview op={{ ...op, boss }} canXUp={notBoss} />,
    signups: (
      <SignUps
        total={24}
        waitlist={waitlist}
        canInvite={isBoss}
        showWaitlist={showWaitlist}
        state={ended ? 'done' : 'live'}
      />
    ),
    attendance: <Attendance live={!ended} member={notBoss} />,
    summary: <Summary />,
  };
  const status: Tracking = notBoss || needsRead ? 'off' : tracking;
  return (
    <div className="mx-auto max-w-page space-y-4 px-4 pt-4 pb-8">
      <Link to="/fleets" className={entityLinkClassName('text-sm')}>
        ‹ Fleets
      </Link>
      <PageHeader
        title={op.title}
        meta={<StatePill state={op.state} />}
        actions={
          <>
            {!ended && <Button>End op</Button>}
            <HeaderMoreMenu>
              <DropdownMenuItem>Edit</DropdownMenuItem>
              <DropdownMenuItem>Duplicate</DropdownMenuItem>
              <DropdownMenuItem>Copy link</DropdownMenuItem>
              {!ended && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-danger">Cancel op</DropdownMenuItem>
                </>
              )}
            </HeaderMoreMenu>
          </>
        }
      />
      {notBoss && !ended && <TrackingStatusChip status="other" boss={boss} />}
      {!ended && !notBoss && !needsRead && (
        <TrackingStatusChip
          status={status}
          action={
            status === 'running' || status === 'server' ? (
              <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
                <Button size="sm">Stop tracking</Button>
                {status === 'running' && <ServerTrackingSwitch />}
              </span>
            ) : isBoss ? (
              <Button size="sm" variant="primary">
                {status === 'off' ? 'Start tracking' : 'Resume tracking'}
              </Button>
            ) : null
          }
        />
      )}
      <p className="text-xs text-text-dim">
        {ended
          ? 'Attendance was recorded for every pilot in the fleet, whether or not they use Neocom Desk.'
          : 'Attendance is tracked for every pilot in the fleet, whether or not they use Neocom Desk.'}
      </p>
      {needsRead && (
        <ReauthBanner
          title="Permission needed to read your fleet"
          hint="Tracking and the waitlist need to see who is in your fleet. We read it only while you are tracking."
          actionLabel="Grant in EVE"
          onLogin={() => {}}
        />
      )}
      <Tabs
        tabsId={tabsId}
        label="Fleet op views"
        value={tab}
        onChange={(id) => setTab(id as DetailTab)}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'signups', label: showWaitlist ? 'Sign-ups (24 + 3)' : 'Sign-ups (24)' },
          { id: 'attendance', label: 'Attendance' },
          ...(ended ? [{ id: 'summary', label: 'Summary' }] : []),
        ]}
      />
      <TabPanel tabsId={tabsId} tabId={tab}>
        {panels[tab]}
      </TabPanel>
    </div>
  );
}
