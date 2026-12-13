import { PageHeader } from '@/components/ui';
import type { KindView, TableModel } from '@/features/overview/widgets/data/types';
import { flexRule, GRID_GAP, PHONE_GRID_GAP } from '@/features/overview/widgets/gridStyle';
import type { WidgetSize, WidgetView } from '@/features/overview/widgets/kinds';
import { Widget } from '@/features/overview/widgets/Widget';
import { useIsPhone } from '@/lib/useIsPhone';
import { DOCTRINE_HULLS, OPS } from './fleetOpsFixtures';
import { NewComponent } from './NewComponent';

const NOW = new Date(Date.UTC(2026, 11, 12, 19, 40));

const UPCOMING = OPS.filter((op) => op.state === 'live' || op.state === 'planned');

const whenCell = (op: (typeof UPCOMING)[number]) =>
  op.state === 'live'
    ? { text: 'Live now', tone: 'good' as const }
    : op.startsAt.replace(/^\D{3} /, '').replace(' EVE', '');

const UPCOMING_TABLE: TableModel = {
  fitWidth: true,
  columns: [
    { key: 'op', label: 'Op', nameFloor: true, grow: true, priority: 0, minWidth: 112 },
    { key: 'when', label: 'When (EVE)', priority: 1, minWidth: 104 },
    { key: 'signed', label: 'Signed up', align: 'end', priority: 2 },
  ],
  rows: UPCOMING.map((op) => ({
    key: op.id,
    to: `/fleets/${op.id}`,
    cells: [op.title, whenCell(op), String(op.signedUp)],
  })),
};

const CORP_TABLE: TableModel = {
  fitWidth: true,
  columns: [
    { key: 'op', label: 'Op', nameFloor: true, grow: true, priority: 0, minWidth: 112 },
    { key: 'when', label: 'When (EVE)', priority: 1, minWidth: 104 },
    { key: 'fc', label: 'FC', priority: 3 },
    { key: 'signed', label: 'Signed up', align: 'end', priority: 2 },
  ],
  rows: UPCOMING.filter((op) => op.audience === 'corp' || op.audience === 'alliance').map((op) => ({
    key: op.id,
    to: `/fleets/${op.id}`,
    cells: [op.title, whenCell(op), op.boss, String(op.signedUp)],
  })),
};

const COVERAGE_TABLE: TableModel = {
  fitWidth: true,
  columns: [
    { key: 'hull', label: 'Hull', nameFloor: true, grow: true, priority: 0, minWidth: 112 },
    { key: 'role', label: 'Role', priority: 2, minWidth: 88 },
    { key: 'have', label: 'In fleet', align: 'end', priority: 1, minWidth: 128 },
  ],
  rows: DOCTRINE_HULLS.map((hull) => ({
    key: hull.hull,
    cells: [
      hull.hull,
      hull.role,
      {
        text: `${hull.have} / ${hull.want}`,
        tone: hull.have < hull.want ? ('caution' as const) : ('good' as const),
        bar: Math.min(1, hull.have / hull.want),
      },
    ],
  })),
};

function view(
  value: string,
  secondary: string,
  table: TableModel,
  overrides: Partial<KindView> = {}
): KindView {
  return {
    status: {
      loading: false,
      needsPermission: false,
      error: false,
      hasData: true,
      isEmpty: false,
    },
    fetchedAt: NOW,
    fromCache: false,
    number: { value, tone: 'clear', secondary: { text: secondary } },
    rows: [],
    table,
    deadlines: [],
    summary: `${value}, ${secondary}`,
    to: '/fleets',
    ...overrides,
  };
}

const OVERVIEW_VIEW = view('1 live', '3 planned', UPCOMING_TABLE);

const EMPTY_VIEW = view('0', '', UPCOMING_TABLE, {
  status: {
    loading: false,
    needsPermission: false,
    error: false,
    hasData: true,
    isEmpty: true,
  },
  emptyMessage: 'No fleet ops planned',
  emptyHint: 'Ops from your corp, alliance and Communities show here.',
  emptyLinkLabel: 'Plan a fleet op',
});

const TURNOUT = [18, 24, 12, 31, 27, 22, 44, 31];

const TURNOUT_VIEW = view('31', 'pilots, last op', UPCOMING_TABLE, {
  chart: {
    kind: 'bars',
    values: TURNOUT,
    max: '44 pilots',
    xStart: '16 Nov',
    xEnd: 'today',
    barLabels: TURNOUT.map((n) => `${n}`),
    summary: 'Pilots per fleet op, last 30 days',
  },
});

interface Slot {
  readonly id: string;
  readonly title: string;
  readonly size: WidgetSize;
  readonly view: WidgetView;
  readonly model: KindView;
}

function Board({ title, slots }: { title: string; slots: readonly Slot[] }) {
  const phone = useIsPhone();
  return (
    <div className="mx-auto grid max-w-page grid-cols-1 gap-3 px-4 pt-3 pb-8">
      <PageHeader title={title} />
      <div
        className="flex flex-wrap items-start"
        style={{ gap: phone ? PHONE_GRID_GAP : GRID_GAP }}
      >
        {slots.map((slot) => (
          <div key={slot.id} style={flexRule(slot.size, phone)}>
            <NewComponent name="FleetOpsWidget">
              <Widget
                widget={{
                  id: slot.id,
                  kind: 'comingUp',
                  title: slot.title,
                  size: slot.size,
                  view: slot.view,
                  scope: 'header',
                }}
                previewView={slot.model}
              />
            </NewComponent>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OverviewFleetBoard() {
  return (
    <Board
      title="Overview"
      slots={[
        { id: 'list', title: 'Fleet ops', size: 'L', view: 'table', model: OVERVIEW_VIEW },
        { id: 'count', title: 'Fleet ops', size: 'S', view: 'number', model: OVERVIEW_VIEW },
      ]}
    />
  );
}

export function EmptyFleetBoard() {
  return (
    <Board
      title="Overview"
      slots={[{ id: 'empty', title: 'Fleet ops', size: 'M', view: 'table', model: EMPTY_VIEW }]}
    />
  );
}

export function CorpFleetBoard() {
  return (
    <Board
      title="Corp Board"
      slots={[
        {
          id: 'corp-ops',
          title: 'Corp fleet ops',
          size: 'L',
          view: 'table',
          model: view('1 live', '1 planned', CORP_TABLE),
        },
        {
          id: 'corp-coverage',
          title: 'Live op roles',
          size: 'M',
          view: 'table',
          model: view('31 in fleet', 'Ferox Railguns', COVERAGE_TABLE, { to: '/fleets/op-1' }),
        },
      ]}
    />
  );
}

const SIZES: readonly WidgetSize[] = ['S', 'M', 'L', 'F'];

export function FleetWidgetSizes({ view: shown }: { view: WidgetView }) {
  return (
    <Board
      title={`Fleet ops widget: ${shown}`}
      slots={SIZES.map((size) => ({
        id: `${shown}-${size}`,
        title: shown === 'chart' ? 'Fleet turnout' : 'Fleet ops',
        size,
        view: shown,
        model: shown === 'chart' ? TURNOUT_VIEW : OVERVIEW_VIEW,
      }))}
    />
  );
}
