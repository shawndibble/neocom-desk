import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  DataTable,
  EmptyState,
  FilterChip,
  LiveStatus,
  Panel,
  ProgressBar,
  SegmentedControl,
  SlideOver,
  Toast,
} from '@/components/ui';
import { buttonClassName } from '@/components/ui/buttonClassName';
import type { DataTableColumn } from '@/components/ui/dataTableTypes';
import { IskDelta } from '@/components/ui/IskDelta';
import { HOME, type LoopLeg } from '@/engine/market/haulingLoop';
import { multibuyText } from '@/engine/market/haulingPlan';
import { routeStopsHref } from '@/features/route/routeSafetyLink';
import { useSystemName } from '@/features/route/useSolarSystems';
import { writeToClipboard } from '@/lib/clipboard';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { DAILY_JOB_HUBS, type TradeHub } from '@/market/hubs';
import { HAUL_SHAPES, type HaulShape } from './haulingData';
import { HaulingTripRail } from './HaulingTripRail';
import { RAIL_GRID } from './haulingTableWidths';
import type { HaulingLoopResult, HaulingLoopState, LoopLegPlan } from './useHaulingLoop';

type LoopHubId = TradeHub['id'];

export function LoopControls({
  shape,
  onShapeChange,
  hubs,
  onHubsChange,
}: {
  shape: HaulShape;
  onShapeChange: (shape: HaulShape) => void;
  hubs?: ReadonlySet<LoopHubId>;
  onHubsChange?: (hubs: ReadonlySet<LoopHubId>) => void;
}) {
  const { t } = useTranslation();
  const toggle = (id: LoopHubId) => {
    const next = new Set(hubs);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onHubsChange?.(next);
  };
  return (
    <>
      <SegmentedControl
        label={t('market.hauling.loop.shapeLabel')}
        size="sm"
        value={shape}
        onChange={onShapeChange}
        options={HAUL_SHAPES.map((value) => ({
          value,
          label: t(`market.hauling.loop.shapes.${value}`),
        }))}
      />
      {hubs && (
        <div
          role="group"
          aria-label={t('market.hauling.loop.hubs')}
          className="flex flex-wrap items-center gap-1.5"
        >
          {DAILY_JOB_HUBS.map((hub) => (
            <FilterChip
              key={hub.id}
              label={hub.systemName}
              selected={hubs.has(hub.id)}
              onToggle={() => toggle(hub.id)}
            />
          ))}
        </div>
      )}
    </>
  );
}

type Leg = LoopLeg<LoopLegPlan> & { n: number };

const linesOf = (leg: Leg) =>
  (leg.plan?.trip.lines ?? [])
    .filter((line) => line.selected && line.quantity > 0)
    .sort((a, b) => b.profit - a.profit);

const carries = (leg: Leg) => (leg.plan?.trip.totals.items ?? 0) > 0;

function useLegColumns(nameOf: (id: string) => string): DataTableColumn<Leg>[] {
  const { t } = useTranslation();
  return [
    {
      id: 'leg',
      header: t('market.hauling.loop.columns.leg'),
      width: '3.5rem',
      render: (l) => l.n,
    },
    {
      id: 'route',
      header: t('market.hauling.loop.columns.route'),
      primary: true,
      render: (l) => t('market.hauling.loop.route', { from: nameOf(l.from), to: nameOf(l.to) }),
    },
    {
      id: 'jumps',
      header: t('market.hauling.loop.columns.jumps'),
      align: 'right',
      render: (l) => (l.jumps === null ? '—' : formatCount(l.jumps)),
    },
    {
      id: 'cargo',
      header: t('market.hauling.loop.columns.cargo'),
      align: 'right',
      render: (l) =>
        carries(l) ? (
          t('market.hauling.loop.cargo', {
            m3: formatCount(Math.round(l.plan!.trip.totals.volumeM3)),
            count: l.plan!.trip.totals.items,
          })
        ) : (
          <span className="text-text-dim">{t('market.hauling.loop.empty')}</span>
        ),
    },
    {
      id: 'profit',
      header: t('market.hauling.loop.columns.profit'),
      align: 'right',
      cardCorner: true,
      render: (l) =>
        carries(l) ? (
          <IskDelta amount={l.plan!.trip.totals.profit} decimals={0} />
        ) : (
          <span className="text-text-dim">—</span>
        ),
    },
  ];
}

function LegItems({ leg, nameOf }: { leg: Leg; nameOf: (id: string) => string }) {
  const { t } = useTranslation();
  const lines = linesOf(leg);
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-text-dim">
        {t('market.hauling.loop.legLead', { from: nameOf(leg.from), to: nameOf(leg.to) })}
      </p>
      <ul className="flex flex-col divide-y divide-line">
        {lines.map((line) => (
          <li key={line.typeId} className="flex items-baseline gap-2 py-1.5 tabular-nums">
            <span className="min-w-0 flex-1 truncate">{line.name}</span>
            <span className="text-text-dim">{formatCount(line.quantity)}</span>
            <IskDelta amount={line.profit} decimals={0} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function LoopReady({
  result,
  railShown,
  budgetSet,
}: {
  result: HaulingLoopResult;
  railShown: boolean;
  budgetSet: boolean;
}) {
  const { t } = useTranslation();
  const { loop, hubOf, startHub, startSystemId, preference } = result;
  const homeName = useSystemName(startHub ? null : startSystemId);
  const nameOf = (id: string) => (id === HOME ? (homeName ?? '…') : (hubOf(id)?.systemName ?? id));
  const columns = useLegColumns(nameOf);
  const legs: Leg[] = (loop?.legs ?? []).map((leg, i) => ({ ...leg, n: i + 1 }));
  const firstCarrying = legs.find(carries)?.n ?? null;
  const order = legs.map((leg) => leg.from).join('>');
  const [picked, setPicked] = useState({ order, n: firstCarrying });
  const [slideOpen, setSlideOpen] = useState(false);
  if (picked.order !== order) {
    setPicked({ order, n: firstCarrying });
    setSlideOpen(false);
  }
  const selected = legs.find((l) => l.n === picked.n) ?? null;
  const { copied, flash } = useCopyFeedback<'copied' | 'failed'>(2000);

  if (!loop || firstCarrying === null) {
    return (
      <Panel padded={false}>
        <EmptyState
          title={t('market.hauling.loop.nothingTitle')}
          hint={t('market.hauling.loop.nothingHint')}
        />
      </Panel>
    );
  }

  async function copyLeg(leg: Leg) {
    const lines = linesOf(leg);
    try {
      await writeToClipboard(multibuyText(lines));
      flash('copied');
    } catch {
      flash('failed');
    }
  }
  const copyButton = selected && (
    <Button size="sm" onClick={() => void copyLeg(selected)}>
      {t('market.hauling.copyMultibuy')}
    </Button>
  );
  const stops = loop.legs.slice(0, -1).map((leg) => {
    const hub = hubOf(leg.to)!;
    return { systemId: hub.systemId, stationId: hub.stationId };
  });
  const flyHref = routeStopsHref(startSystemId, stops, preference, true);
  const startLine = result.located
    ? t('market.hauling.loop.startHere', { system: startHub?.systemName ?? homeName ?? '…' })
    : t('market.hauling.loop.startUnknown', { hub: startHub?.systemName ?? '' });

  const table = (
    <Panel padded={false}>
      <div className="flex flex-col gap-1 px-3 py-3">
        <p className="text-sm text-text-dim">{startLine}</p>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-sm text-text-dim">{t('market.hauling.loop.bestOrder')}</span>
          <span className="text-xl font-semibold tabular-nums">
            {loop.iskPerJump === null
              ? t('market.hauling.loop.iskPerJumpUnknown')
              : t('market.hauling.loop.iskPerJump', { isk: formatIsk(loop.iskPerJump) })}
          </span>
          <span className="tabular-nums">
            {loop.jumps === null
              ? t('market.hauling.loop.totalsNoJumps', { profit: formatIsk(loop.profit) })
              : t('market.hauling.loop.totals', {
                  profit: formatIsk(loop.profit),
                  count: loop.jumps,
                })}
          </span>
        </div>
        <p className="text-sm text-text-dim">
          {t('market.hauling.loop.emptiesNote')}
          {budgetSet && ` ${t('market.hauling.loop.budgetNote')}`}
        </p>
      </div>
      <DataTable
        label={t('market.hauling.loop.legsLabel')}
        columns={columns}
        rows={legs}
        rowKey={(l) => l.n}
        selectedRowKey={railShown ? picked.n : null}
        rowClickable={carries}
        onRowClick={(l) => {
          setPicked({ order, n: l.n });
          setSlideOpen(true);
        }}
      />
      <div className="flex justify-end border-t border-line px-3 py-2.5">
        <Link to={flyHref} className={buttonClassName({ variant: 'primary', size: 'sm' })}>
          {t('market.hauling.loop.fly')}
        </Link>
      </div>
    </Panel>
  );

  const legTitle =
    selected &&
    t('market.hauling.loop.legTitle', {
      n: selected.n,
      from: nameOf(selected.from),
      to: nameOf(selected.to),
    });

  return (
    <>
      {railShown ? (
        <div className="grid items-start gap-4" style={RAIL_GRID}>
          {table}
          <HaulingTripRail
            detail={null}
            onBack={() => {}}
            detailKey={picked.n ?? undefined}
            trip={
              selected ? (
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-semibold">{legTitle}</p>
                  <LegItems leg={selected} nameOf={nameOf} />
                </div>
              ) : (
                <p className="text-sm text-text-dim">{t('market.hauling.loop.selectLeg')}</p>
              )
            }
            footer={copyButton}
          />
        </div>
      ) : (
        <>
          {table}
          <SlideOver
            open={slideOpen && selected !== null}
            onClose={() => setSlideOpen(false)}
            contentKey={picked.n ?? undefined}
            title={legTitle}
            actions={copyButton}
          >
            {selected && <LegItems leg={selected} nameOf={nameOf} />}
          </SlideOver>
        </>
      )}
      {copied === 'copied' && <Toast message={t('market.hauling.copied')} />}
      {copied === 'failed' && <Toast message={t('market.hauling.loop.copyFailed')} tone="danger" />}
    </>
  );
}

export function HaulingLoopPanel({
  state,
  refresh,
  railShown,
  budgetSet,
}: {
  state: HaulingLoopState;
  refresh: () => void;
  railShown: boolean;
  budgetSet: boolean;
}) {
  const { t } = useTranslation();
  if (state.status === 'idle')
    return (
      <Panel padded={false}>
        <EmptyState title={t('market.hauling.loop.pickTwo')} />
      </Panel>
    );
  if (state.status === 'error')
    return (
      <Panel padded={false}>
        <EmptyState
          title={t('market.hauling.errorTitle')}
          hint={t('market.hauling.errorHint')}
          action={<Button onClick={refresh}>{t('market.hauling.retry')}</Button>}
        />
      </Panel>
    );
  if (state.status === 'loading') {
    const text = t('market.hauling.loop.scanning', {
      done: Math.floor(state.done),
      total: state.total,
    });
    return (
      <Panel padded={false}>
        <div className="flex flex-col gap-2 px-3 py-6">
          <LiveStatus>{text}</LiveStatus>
          <span className="text-sm text-text-dim">{text}</span>
          <ProgressBar label={text} value={state.done} max={state.total} decorative />
        </div>
      </Panel>
    );
  }
  return <LoopReady result={state} railShown={railShown} budgetSet={budgetSet} />;
}
