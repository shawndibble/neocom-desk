import { opState } from '@/engine/fleets/ops';
import { hullRows, roleRows } from '@/engine/fleets/opView';
import type { FleetOp } from '@/engine/fleets/types';
import { eveCalendarTime } from '@/lib/eveTime';
import type { Translate } from '@/lib/translate';
import type { ChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { blank, statusOf, type Builder } from './builderKit';
import type { KindView, TableCell, TableColumn, TableModel } from './types';

const PATH = '/fleets';
const BARS: Record<WidgetSize, number> = { S: 5, M: 8, L: 14, F: 20 };

function openOps(ops: readonly FleetOp[]): FleetOp[] {
  return ops
    .filter((op) => opState(op) === 'live' || opState(op) === 'planned')
    .sort(
      (a, b) =>
        Number(opState(b) === 'live') - Number(opState(a) === 'live') || a.startsAt - b.startsAt
    );
}

export function isCorpOp(op: FleetOp, corporationId: number | null): boolean {
  if (op.audience.kind === 'alliance') return true;
  return op.audience.kind === 'corp' && op.audience.id === String(corporationId);
}

function whenCell(op: FleetOp, t: Translate): TableCell {
  if (opState(op) === 'live') {
    return { text: t('overview.widgets.fleetOps.liveNow'), tone: 'good' };
  }
  return eveCalendarTime(op.startsAt);
}

function opTable(t: Translate, ops: readonly FleetOp[], extra: readonly Extra[]): TableModel {
  const column = (key: string) => t(`overview.widgets.fleetOps.col.${key}`);
  const columns: TableColumn[] = [
    {
      key: 'op',
      label: column('op'),
      nameFloor: true,
      wrap: true,
      grow: true,
      priority: 0,
      minWidth: 112,
    },
    { key: 'when', label: column('when'), priority: 1, minWidth: 104 },
    ...extra.map((key) => ({ key, label: column(key), priority: 3, minWidth: 120 })),
    { key: 'signed', label: column('signed'), align: 'end', priority: 2 },
  ];
  return {
    fitWidth: true,
    columns,
    rows: ops.map((op) => ({
      key: op.id,
      to: `${PATH}/${op.id}`,
      cells: [
        op.name,
        whenCell(op, t),
        ...extra.map((key) => (key === 'fc' ? op.bossName : op.audience.name)),
        String(op.signUps.length),
      ],
    })),
  };
}

type Extra = 'fc' | 'audience';

function turnout(ops: readonly FleetOp[], t: Translate): Partial<Record<WidgetSize, ChartModel>> {
  const done = ops
    .filter((op) => opState(op) === 'done')
    .sort((a, b) => a.endedAt! - b.endedAt!)
    .map((op) => op.attendance.pilots.length);
  if (done.length === 0) return {};
  const chart = (size: WidgetSize): ChartModel => {
    const values = done.slice(-BARS[size]);
    const mean = Math.round(values.reduce((sum, n) => sum + n, 0) / values.length);
    return {
      kind: 'bars',
      values,
      max: t('overview.widgets.fleetOps.pilots', { count: Math.max(...values) }),
      xStart: t('overview.widgets.fleetOps.opsAgo', { count: values.length }),
      xEnd: t('overview.widgets.fleetOps.lastOp'),
      summary: t('overview.widgets.fleetOps.turnout', { count: values.length }),
      ...(size === 'S' ? {} : { barLabels: values.map(String) }),
      ...(size === 'L' || size === 'F'
        ? { ref: { value: mean, label: t('overview.widgets.fleetOps.average', { count: mean }) } }
        : {}),
    };
  };
  return { S: chart('S'), M: chart('M'), L: chart('L'), F: chart('F') };
}

function opsView(
  t: Translate,
  ops: readonly FleetOp[],
  status: KindView['status'],
  emptyKey: string,
  extra: readonly Extra[]
): KindView {
  const open = openOps(ops);
  const live = open.filter((op) => opState(op) === 'live').length;
  const planned = open.length - live;
  const liveText = t('overview.widgets.fleetOps.live', { count: live });
  const plannedText = t('overview.widgets.fleetOps.planned', { count: planned });
  const value = live > 0 ? liveText : plannedText;
  const secondary = live > 0 ? plannedText : '';
  const base: KindView = {
    ...blank(PATH, status),
    number: { value, tone: 'clear', ...(secondary && { secondary: { text: secondary } }) },
    summary: [value, secondary].filter(Boolean).join(', '),
    charts: turnout(ops, t),
  };
  if (open.length === 0) {
    return {
      ...base,
      emptyMessage: t(`${emptyKey}.empty`),
      emptyHint: t(`${emptyKey}.emptyHint`),
      emptyLinkLabel: t('overview.widgets.fleetOps.plan'),
    };
  }
  return {
    ...base,
    table: opTable(t, open, extra),
    tables: { L: opTable(t, open, ['fc', ...extra]), F: opTable(t, open, ['fc', 'audience']) },
  };
}

export const fleetOps: Builder = (feeds, { t }) => {
  const feed = feeds.fleetOps;
  if (!feed?.data) return blank(PATH, statusOf(feed));
  const { ops } = feed.data;
  return opsView(
    t,
    ops,
    statusOf(feed, { isEmpty: openOps(ops).length === 0 }),
    'overview.widgets.fleetOps',
    []
  );
};

export const corpFleetOps: Builder = (feeds, { t }) => {
  const feed = feeds.fleetOps;
  if (!feed?.data) return blank(PATH, statusOf(feed));
  const ops = feed.data.ops.filter((op) => isCorpOp(op, feed.data!.corporationId));
  return opsView(
    t,
    ops,
    statusOf(feed, { isEmpty: openOps(ops).length === 0 }),
    'overview.widgets.corpFleetOps',
    ['fc']
  );
};

export const corpFleetRoles: Builder = (feeds, { t }) => {
  const feed = feeds.fleetOps;
  if (!feed?.data) return blank(PATH, statusOf(feed));
  const { ops, corporationId, hullNames } = feed.data;
  const op = openOps(ops).find(
    (each) => opState(each) === 'live' && isCorpOp(each, corporationId) && each.fits.length > 0
  );
  if (!op) {
    return {
      ...blank(PATH, statusOf(feed, { isEmpty: true })),
      emptyMessage: t('overview.widgets.corpFleetRoles.empty'),
    };
  }
  const inFleet = roleRows(op).reduce((sum, row) => sum + row.have, 0);
  const value = t('overview.widgets.corpFleetRoles.inFleet', { count: inFleet });
  const column = (key: string) => t(`overview.widgets.corpFleetRoles.col.${key}`);
  return {
    ...blank(`${PATH}/${op.id}`, statusOf(feed)),
    number: { value, tone: 'clear', secondary: { text: op.name } },
    summary: `${value}, ${op.name}`,
    table: {
      fitWidth: true,
      columns: [
        {
          key: 'hull',
          label: column('hull'),
          nameFloor: true,
          grow: true,
          priority: 0,
          minWidth: 112,
        },
        { key: 'role', label: column('role'), priority: 2, minWidth: 88 },
        { key: 'have', label: column('have'), align: 'end', priority: 1, minWidth: 128 },
      ],
      rows: hullRows(op).map((hull) => ({
        key: String(hull.shipTypeId),
        cells: [
          hullNames.get(hull.shipTypeId) ?? `#${hull.shipTypeId}`,
          t(`fleets.op.role.${hull.role}`),
          hull.wanted === null
            ? String(hull.have)
            : {
                text: `${hull.have} / ${hull.wanted}`,
                tone: hull.have < hull.wanted ? 'caution' : 'good',
                bar: hull.wanted === 0 ? 1 : Math.min(1, hull.have / hull.wanted),
              },
        ],
      })),
    },
  };
};
