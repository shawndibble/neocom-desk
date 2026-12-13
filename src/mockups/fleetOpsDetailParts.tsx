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
  MenuItem,
  MenuSeparator,
  PageHeader,
  Panel,
  ProgressBar,
  ReauthBanner,
  RowActionsMenu,
  StatChip,
  StatChips,
  Tabs,
  TabPanel,
  Tooltip,
  useTabsId,
  ValueList,
  ValueRow,
  type DataTableColumn,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { Well } from '@/components/ui/Well';
import { MINUTE_MS } from '@/lib/age';
import { eveTimeOfDay } from '@/lib/eveTime';
import { NewComponent } from './NewComponent';
import {
  DOCTRINE_HULLS,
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
  SRP_CLAIMS,
  type MockSignUp,
} from './fleetOpsDetailFixtures';
import {
  PilotName,
  ShipName,
  StatePill,
  TrackingStatusChip,
  type Tracking,
} from './fleetOpsSharedParts';
import { WaitlistBoard, type WaitlistVariant } from './fleetOpsWaitlistParts';

export type DetailTab = 'overview' | 'signups' | 'waitlist' | 'attendance' | 'report' | 'linked';

const LIVE = OPS[0]!;
const ENDED: MockOp = { ...OPS[0]!, state: 'done' };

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
            <ValueRow label="Doctrine" value={op.doctrine ?? 'Any ship'} />
            <ValueRow label="Run by" value={<PilotName name={op.creator} portrait={false} />} />
            <ValueRow label="Fleet boss" value={<PilotName name={op.boss} portrait={false} />} />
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

const signUpColumns: DataTableColumn<MockSignUp>[] = [
  { id: 'pilot', header: 'Pilot', primary: true, render: (s) => <PilotName name={s.name} /> },
  { id: 'role', header: 'Role', render: (s) => s.role, sortValue: (s) => s.role },
  {
    id: 'ship',
    header: 'Ship',
    render: (s) => <ShipName typeId={s.shipTypeId} name={s.ship} />,
    sortValue: (s) => s.ship,
  },
  {
    id: 'answer',
    header: 'Answer',
    render: (s) => (
      <Pill tone={s.answer === 'coming' ? 'success' : 'neutral'}>
        {s.answer === 'coming' ? 'Coming' : 'Maybe'}
      </Pill>
    ),
    phoneHidden: true,
  },
  { id: 'when', header: 'Signed up', phoneHidden: true, render: (s) => s.when },
];

function SignUps() {
  const columns = usePhoneColumns(signUpColumns);
  return (
    <Panel title="Sign-ups" meta="24 pilots, sample shown" padded={false}>
      <DataTable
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
        rows={SIGN_UPS}
        rowKey={(s) => s.name}
        rowMoreActions
        rowContextMenu={(s, tr) => (
          <RowActionsMenu
            name={s.name}
            modal={false}
            linksKeepBrowserMenu
            items={
              <>
                <MenuItem>Public checks</MenuItem>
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
    { id: 'pilot', header: 'Pilot', primary: true, render: (p) => <PilotName name={p.name} /> },
    { id: 'ship', header: 'Ship', render: (p) => <ShipName typeId={p.shipTypeId} name={p.ship} /> },
    { id: 'system', header: live ? 'System' : 'Last system', render: (p) => p.system },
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
      render: (p) => <Timeline name={p.name} />,
    },
    {
      id: 'doctrine',
      header: 'Doctrine',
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

function Attendance({ live }: { live: boolean }) {
  return (
    <Panel
      title={live ? 'In fleet now' : 'Attendance'}
      meta={live ? '31 pilots, sample shown' : '31 pilots over 1h 14m, sample shown'}
      padded={false}
    >
      {!live && <ServerCopyNote className="px-3 py-2" />}
      <NewComponent name="AttendanceTimeline">
        <DataTable
          label="Attendance"
          stackLayout="dense"
          columns={attendanceColumns(live)}
          rows={PILOTS}
          rowKey={(p) => p.id}
          defaultSort={{ columnId: 'minutes', direction: 'desc' }}
        />
      </NewComponent>
    </Panel>
  );
}

function Report() {
  return (
    <div className="space-y-4">
      <Panel
        title="Summary"
        actions={
          <span className="flex gap-2">
            <Button size="sm">Copy report</Button>
            <Button size="sm">Download</Button>
          </span>
        }
      >
        <ServerCopyNote className="mb-2" />
        <StatChips>
          <StatChip label="Pilots" value="31" emphasis />
          <StatChip label="Signed up and came" value="21 of 24" />
          <StatChip label="Walk-ins" value="10" />
          <StatChip label="Length" value="1h 14m" />
          <StatChip label="Median time" value="1h 06m" />
          <StatChip label="Tracking gaps" value="None" />
        </StatChips>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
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

function Linked() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Fleet payouts" actions={<Button size="sm">Add payout</Button>}>
        <ul className="space-y-2 text-sm">
          {PAYOUTS.map((p) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-2">
              <Link to="/communities?tab=payouts&payout=pay-1" className={entityLinkClassName()}>
                {p.name}
              </Link>
              <span className="tabular-nums text-text-dim">
                {p.isk} · {p.status}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="SRP claims" actions={<Button size="sm">Attach claim</Button>}>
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
    </div>
  );
}

export function FleetOpDetail({
  initialTab = 'overview',
  ended = false,
  tracking = 'running',
  notBoss = false,
  needsRead = false,
  waitlist = 'board',
}: {
  initialTab?: DetailTab;
  ended?: boolean;
  tracking?: Tracking;
  notBoss?: boolean;
  needsRead?: boolean;
  waitlist?: WaitlistVariant;
}) {
  const tabsId = useTabsId();
  const [tab, setTab] = useState<DetailTab>(initialTab);
  const op = ended ? ENDED : LIVE;
  const boss = notBoss || tracking === 'paused-boss' ? 'Kade Orrin' : op.boss;
  const isBoss = boss === VIEWER;
  const panels: Record<DetailTab, ReactNode> = {
    overview: <Overview op={{ ...op, boss }} canXUp={notBoss} />,
    signups: <SignUps />,
    waitlist: <WaitlistBoard variant={waitlist} canInvite={isBoss} />,
    attendance: <Attendance live={!ended} />,
    report: <Report />,
    linked: <Linked />,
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
      {!ended && !notBoss && !needsRead && (
        <TrackingStatusChip
          status={status}
          action={
            status === 'running' || status === 'server' ? (
              <Button size="sm">Stop tracking</Button>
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
      {notBoss && (
        <Well tone="warning" size="lg">
          <p className="text-sm">
            {boss} is fleet boss. Only the boss can read who is in the fleet. Ask them to pass it to
            you, or to open this op and start tracking.
          </p>
        </Well>
      )}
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
          { id: 'signups', label: 'Sign-ups', count: 24 },
          ...(ended
            ? []
            : [{ id: 'waitlist', label: 'Waitlist', count: 3, countTone: 'warning' as const }]),
          { id: 'attendance', label: 'Attendance' },
          ...(ended ? [{ id: 'report', label: 'Report' }] : []),
          { id: 'linked', label: 'Linked' },
        ]}
      />
      <TabPanel tabsId={tabsId} tabId={tab}>
        {panels[tab]}
      </TabPanel>
    </div>
  );
}
