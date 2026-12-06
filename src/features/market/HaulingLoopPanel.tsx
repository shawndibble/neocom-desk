import { useState, type ReactNode } from 'react';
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
  StatChip,
  StatChips,
  Toast,
} from '@/components/ui';
import { buttonClassName } from '@/components/ui/buttonClassName';
import type { DataTableColumn } from '@/components/ui/dataTableTypes';
import { IskDelta } from '@/components/ui/IskDelta';
import type { CarryLine } from '@/engine/market/haulingCarry';
import { HOME, type LoopLeg } from '@/engine/market/haulingLoop';
import { holdsCapacityM3, holdsUsedM3, multibuyText } from '@/engine/market/haulingPlan';
import { routeStopsHref } from '@/features/route/routeSafetyLink';
import { useSystemName } from '@/features/route/useSolarSystems';
import { writeToClipboard } from '@/lib/clipboard';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { formatTripM3 } from './format';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { DAILY_JOB_HUBS, type TradeHub } from '@/market/hubs';
import { HAUL_SHAPES, type HaulShape } from './haulingData';
import type { HaulingLoopResult, HaulingLoopState, LoopLegPlan } from './useHaulingLoop';

type LoopHubId = TradeHub['id'];

export function ShapeToggle({
  shape,
  onChange,
}: {
  shape: HaulShape;
  onChange: (shape: HaulShape) => void;
}) {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      label={t('market.hauling.loop.shapeLabel')}
      size="sm"
      value={shape}
      onChange={onChange}
      options={HAUL_SHAPES.map((value) => ({
        value,
        label: t(`market.hauling.loop.shapes.${value}`),
      }))}
    />
  );
}

export function LoopHubChips({
  hubs,
  onChange,
}: {
  hubs: ReadonlySet<LoopHubId>;
  onChange: (hubs: ReadonlySet<LoopHubId>) => void;
}) {
  const { t } = useTranslation();
  const toggle = (id: LoopHubId) => {
    const next = new Set(hubs);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange(next);
  };
  return (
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
  );
}

type Leg = LoopLeg<LoopLegPlan> & { n: number };
type Planned = Leg & { plan: LoopLegPlan };

const BINDING_KEYS = {
  sales: 'market.hauling.rail.limitedSales',
  space: 'market.hauling.rail.limitedSpace',
  budget: 'market.hauling.rail.limitedBudget',
} as const;

const byProfit = (lines: readonly CarryLine[]) => [...lines].sort((a, b) => b.profit - a.profit);
const sumM3 = (lines: readonly CarryLine[]) => lines.reduce((sum, l) => sum + l.volumeM3, 0);

const hasCargo = (leg: Leg): leg is Planned =>
  leg.plan !== null && (leg.plan.bought.length > 0 || leg.plan.carriedIn.length > 0);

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
      id: 'hold',
      header: t('market.hauling.loop.columns.hold'),
      align: 'right',
      render: (l) => {
        if (!hasCargo(l))
          return <span className="text-text-dim">{t('market.hauling.loop.empty')}</span>;
        const carried = sumM3(l.plan.carriedIn);
        return (
          <>
            {t('market.hauling.rail.m3', {
              m3: formatTripM3(carried + sumM3(l.plan.bought)),
            })}
            {carried > 0 && (
              <span className="text-text-dim">
                {' '}
                {t('market.hauling.loop.carriedInM3', { m3: formatTripM3(carried) })}
              </span>
            )}
          </>
        );
      },
    },
    {
      id: 'spend',
      header: t('market.hauling.loop.columns.spend'),
      align: 'right',
      render: (l) =>
        l.plan && l.plan.cost > 0 ? (
          formatIsk(l.plan.cost, 0)
        ) : (
          <span className="text-text-dim">—</span>
        ),
    },
    {
      id: 'profit',
      header: t('market.hauling.loop.columns.profit'),
      align: 'right',
      cardCorner: true,
      render: (l) =>
        l.plan && l.plan.bought.length > 0 ? (
          <IskDelta amount={l.plan.profit} decimals={0} />
        ) : (
          <span className="text-text-dim">—</span>
        ),
    },
  ];
}

function useItemColumns(leg: Leg, nameOf: (id: string) => string): DataTableColumn<CarryLine>[] {
  const { t } = useTranslation();
  const sellAt = (line: CarryLine) =>
    line.sellAt === leg.to ? (
      nameOf(line.sellAt)
    ) : (
      <>
        {nameOf(line.sellAt)}{' '}
        <span className="text-text-dim">{t('market.hauling.loop.carryOnTag')}</span>
      </>
    );
  return [
    {
      id: 'item',
      header: t('market.hauling.columns.item'),
      primary: true,
      render: (line) => line.name,
    },
    {
      id: 'bring',
      header: t('market.hauling.columns.bring'),
      align: 'right',
      render: (line) => formatCount(line.quantity),
    },
    {
      id: 'buy',
      header: t('market.hauling.columns.buy'),
      align: 'right',
      render: (line) => formatIsk(line.cost / line.quantity),
    },
    { id: 'sellAt', header: t('market.hauling.loop.columns.sellAt'), render: sellAt },
    {
      id: 'm3',
      header: t('market.hauling.columns.m3'),
      align: 'right',
      render: (line) => formatTripM3(line.volumeM3),
    },
    {
      id: 'profit',
      header: t('market.hauling.columns.profit'),
      align: 'right',
      cardCorner: true,
      render: (line) => <IskDelta amount={line.profit} decimals={0} />,
    },
  ];
}

function useCarriedColumns(leg: Leg, nameOf: (id: string) => string): DataTableColumn<CarryLine>[] {
  const { t } = useTranslation();
  return [
    {
      id: 'item',
      header: t('market.hauling.columns.item'),
      primary: true,
      render: (line) => line.name,
    },
    {
      id: 'bring',
      header: t('market.hauling.columns.bring'),
      align: 'right',
      render: (line) => formatCount(line.quantity),
    },
    {
      id: 'boughtAt',
      header: t('market.hauling.loop.columns.boughtAt'),
      render: (line) => nameOf(line.buyAt),
    },
    {
      id: 'sellAt',
      header: t('market.hauling.loop.columns.sellAt'),
      cardCorner: true,
      render: (line) =>
        line.sellAt === leg.to
          ? nameOf(line.sellAt)
          : `${nameOf(line.sellAt)} ${t('market.hauling.loop.carryOnTag')}`,
    },
    {
      id: 'm3',
      header: t('market.hauling.columns.m3'),
      align: 'right',
      render: (line) => formatTripM3(line.volumeM3),
    },
  ];
}

function LegItems({
  leg,
  nameOf,
  cargoSet,
  copyButton,
}: {
  leg: Planned;
  nameOf: (id: string) => string;
  cargoSet: boolean;
  copyButton: ReactNode;
}) {
  const { t } = useTranslation();
  const columns = useItemColumns(leg, nameOf);
  const carriedColumns = useCarriedColumns(leg, nameOf);
  const { bought, carriedIn, holds, binding } = leg.plan;
  const carryOn = bought.filter((line) => line.sellAt !== leg.to).length;
  const meta = [
    t('market.hauling.loop.meta.items', { count: bought.length }),
    carryOn > 0 && t('market.hauling.loop.meta.carryOn', { count: carryOn }),
    cargoSet &&
      holds.length > 0 &&
      t('market.hauling.loop.meta.free', {
        m3: formatTripM3(Math.max(0, holdsCapacityM3(holds) - holdsUsedM3(holds))),
      }),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Panel
      padded={false}
      title={t('market.hauling.loop.legTitle', {
        n: leg.n,
        from: nameOf(leg.from),
        to: nameOf(leg.to),
      })}
      meta={meta}
      metaOwnRow
      actions={bought.length > 0 ? copyButton : undefined}
    >
      {bought.length > 0 ? (
        <DataTable
          label={t('market.hauling.loop.itemsLabel')}
          columns={columns}
          rows={byProfit(bought)}
          rowKey={(line) => line.typeId}
          stackLayout="dense"
        />
      ) : (
        <p className="px-3 py-3 text-sm text-text-dim">{t('market.hauling.loop.nothingBought')}</p>
      )}
      {binding !== null && (
        <p className="border-t border-line px-3 py-2 text-xs text-text-dim">
          {t(BINDING_KEYS[binding])}
        </p>
      )}
      {carriedIn.length > 0 && (
        <div className="border-t border-line">
          <h3 className="px-3 pt-3 text-sm font-semibold">
            {t('market.hauling.loop.carriedInTitle', { count: carriedIn.length })}
          </h3>
          <DataTable
            label={t('market.hauling.loop.carriedInTitle', { count: carriedIn.length })}
            columns={carriedColumns}
            rows={carriedIn}
            rowKey={(line) => `${line.buyAt}>${line.typeId}`}
            stackLayout="dense"
          />
        </div>
      )}
    </Panel>
  );
}

function LoopReady({
  result,
  budgetSet,
  cargoSet,
  cargoControl,
}: {
  result: HaulingLoopResult;
  budgetSet: boolean;
  cargoSet: boolean;
  cargoControl: ReactNode;
}) {
  const { t } = useTranslation();
  const { loop, hubOf, startHub, startSystemId, preference } = result;
  const homeName = useSystemName(startHub ? null : startSystemId);
  const nameOf = (id: string) => (id === HOME ? (homeName ?? '…') : (hubOf(id)?.systemName ?? id));
  const columns = useLegColumns(nameOf);
  const legs: Leg[] = (loop?.legs ?? []).map((leg, i) => ({ ...leg, n: i + 1 }));
  const firstCarrying = legs.find(hasCargo)?.n ?? null;
  const [pickedLeg, setPickedLeg] = useState(firstCarrying);
  const selected = legs.find((l) => l.n === pickedLeg);
  const { copied, flash } = useCopyFeedback<'copied' | 'failed'>(2000);

  if (!loop || firstCarrying === null) {
    return (
      <Panel padded={false} title={t('market.hauling.loop.title')} actions={cargoControl}>
        <EmptyState
          title={t('market.hauling.loop.nothingTitle')}
          hint={t('market.hauling.loop.nothingHint')}
        />
      </Panel>
    );
  }

  async function copy(lines: readonly CarryLine[]) {
    try {
      await writeToClipboard(multibuyText(byProfit(lines)));
      flash('copied');
    } catch {
      flash('failed');
    }
  }
  const stops = loop.legs.slice(0, -1).map((leg) => {
    const hub = hubOf(leg.to)!;
    return { systemId: hub.systemId, stationId: hub.stationId };
  });
  const flyHref = routeStopsHref(startSystemId, stops, preference, true);
  const startLine = result.located
    ? t('market.hauling.loop.startHere', { system: startHub?.systemName ?? homeName ?? '…' })
    : t('market.hauling.loop.startUnknown', { hub: startHub?.systemName ?? '' });
  const spend = legs.reduce((sum, l) => sum + (l.plan?.cost ?? 0), 0);
  const emptyJumps = legs.reduce((sum, l) => (l.plan === null ? sum + (l.jumps ?? 0) : sum), 0);

  return (
    <div className="flex flex-col gap-4">
      <Panel
        padded={false}
        title={t('market.hauling.loop.title')}
        meta={t('market.hauling.loop.bestOrder')}
        actions={cargoControl}
      >
        <div className="flex flex-col gap-2 px-3 py-3">
          <p className="text-sm text-text-dim">{startLine}</p>
          <StatChips>
            <StatChip
              label={t('market.hauling.loop.chips.iskPerJump')}
              emphasis
              value={
                loop.iskPerJump === null
                  ? t('market.hauling.loop.unknown')
                  : formatIsk(loop.iskPerJump, 0)
              }
            />
            <StatChip
              label={t('market.hauling.loop.chips.profit')}
              value={<IskDelta amount={loop.profit} decimals={0} />}
            />
            <StatChip label={t('market.hauling.loop.chips.spend')} value={formatIsk(spend, 0)} />
            <StatChip
              label={t('market.hauling.loop.chips.jumps')}
              value={
                loop.jumps === null
                  ? t('market.hauling.loop.unknown')
                  : emptyJumps > 0
                    ? t('market.hauling.loop.jumpsWithEmpty', {
                        jumps: formatCount(loop.jumps),
                        empty: formatCount(emptyJumps),
                      })
                    : formatCount(loop.jumps)
              }
            />
          </StatChips>
          {budgetSet && (
            <p className="text-sm text-text-dim">{t('market.hauling.loop.budgetNote')}</p>
          )}
        </div>
        <DataTable
          label={t('market.hauling.loop.legsLabel')}
          columns={columns}
          rows={legs}
          rowKey={(l) => l.n}
          selectedRowKey={pickedLeg}
          rowClickable={hasCargo}
          onRowClick={(l) => setPickedLeg(l.n)}
          stackLayout="dense"
        />
        <div className="flex justify-end border-t border-line px-3 py-2.5">
          <Link to={flyHref} className={buttonClassName({ variant: 'primary', size: 'sm' })}>
            {t('market.hauling.loop.fly')}
          </Link>
        </div>
      </Panel>
      {selected && hasCargo(selected) && (
        <LegItems
          key={selected.n}
          leg={selected}
          nameOf={nameOf}
          cargoSet={cargoSet}
          copyButton={
            <Button size="sm" variant="ghost" onClick={() => void copy(selected.plan.bought)}>
              {t('market.hauling.copyMultibuy')}
            </Button>
          }
        />
      )}
      {copied === 'copied' && <Toast message={t('market.hauling.copied')} />}
      {copied === 'failed' && <Toast message={t('market.hauling.loop.copyFailed')} tone="danger" />}
    </div>
  );
}

export function HaulingLoopPanel({
  state,
  refresh,
  budgetSet,
  cargoSet,
  cargoControl,
}: {
  state: HaulingLoopState;
  refresh: () => void;
  budgetSet: boolean;
  cargoSet: boolean;
  cargoControl: ReactNode;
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
  return (
    <LoopReady
      key={state.loop?.legs.map((leg) => leg.from).join('>') ?? ''}
      result={state}
      budgetSet={budgetSet}
      cargoSet={cargoSet}
      cargoControl={cargoControl}
    />
  );
}
