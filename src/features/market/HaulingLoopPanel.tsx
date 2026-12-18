import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  CollapsiblePanel,
  DataTable,
  Checkbox,
  EmptyState,
  FilterChip,
  LiveNote,
  LiveStatus,
  Panel,
  ProgressBar,
  SegmentedControl,
  SlideOver,
  StatChip,
  StatChips,
  Toast,
} from '@/components/ui';
import { buttonClassName } from '@/components/ui/buttonClassName';
import { tappableRowClassName, touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { InlineError } from '@/components/ui/InlineError';
import type { DataTableColumn } from '@/components/ui/dataTableTypes';
import { IskDelta } from '@/components/ui/IskDelta';
import type { CarryLegPlan, CarryLine } from '@/engine/market/haulingCarry';
import { cx } from '@/lib/cx';
import { HOME, type LoopLeg } from '@/engine/market/haulingLoop';
import {
  holdsCapacityM3,
  holdsUsedM3,
  multibuyText,
  multisellText,
} from '@/engine/market/haulingPlan';
import { routeStopsHref } from '@/features/route/routeSafetyLink';
import { useSystemName } from '@/features/route/useSolarSystems';
import { writeToClipboard } from '@/lib/clipboard';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { BINDING_KEYS, formatTripM3, loadNoteText, slotsFreeText } from './format';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { useElementNarrowerThan } from '@/lib/useElementNarrowerThan';
import { DAILY_JOB_HUBS, type TradeHub } from '@/market/hubs';
import { HAUL_SHAPES, type HaulShape } from './haulingData';
import { HaulingItemDetail } from './HaulingItemDetail';
import { HaulingItemActions } from './HaulingHiddenItems';
import type { HaulingLoopResult } from './haulingLoopAssemble';
import type { HaulingLoopState, LoopEditing, SellNowFill } from './useHaulingLoop';
import {
  loopDefaultSort,
  lineSellPrice,
  useLoopLineColumns,
  type LineEdit,
  type LoopSection,
} from './useHaulingLoopColumns';
import type { OrderSlots } from './useOrderSlots';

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

type Leg = LoopLeg<CarryLegPlan> & { n: number };
export type LoopRoute = { all: boolean; set: (all: boolean) => void };
export type LoopFill = { status: SellNowFill; retry: () => void; set: (on: boolean) => void };
type CopiedList = 'multibuy' | 'multisell';
type Planned = Leg & { plan: CarryLegPlan };

const ITEM_TABLE_MIN_REM = 56;
const LEG_TABLE_MIN_REM = 40;

const lineKey = (line: CarryLine) => `${line.buyAt}>${line.typeId}`;
const byProfit = (lines: readonly CarryLine[]) => [...lines].sort((a, b) => b.profit - a.profit);
const sumM3 = (lines: readonly CarryLine[]) => lines.reduce((sum, l) => sum + l.volumeM3, 0);

const hasCargo = (leg: Leg): leg is Planned =>
  leg.plan !== null &&
  (leg.plan.bought.length > 0 || leg.plan.unticked.length > 0 || leg.plan.carriedIn.length > 0);

const aboardOn = (plan: CarryLegPlan) => [...plan.carriedIn, ...plan.bought];

const soldAt = (leg: Leg) =>
  leg.plan === null
    ? 0
    : aboardOn(leg.plan)
        .filter((line) => line.sellAt === leg.to)
        .reduce((sum, line) => sum + line.cost + line.profit, 0);

function emptyKey(leg: Leg): string {
  if (leg.plan === null) return leg.from === HOME ? 'toFirstHub' : 'backToStart';
  const { binding } = leg.plan;
  return binding === 'budget' || binding === 'slots' ? binding : 'nothing';
}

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
          return (
            <span className="text-text-dim">
              {t(`market.hauling.loop.emptyWhy.${emptyKey(l)}`)}
            </span>
          );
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
      id: 'sell',
      header: t('market.hauling.loop.columns.sell'),
      align: 'right',
      render: (l) => {
        const sold = soldAt(l);
        return sold > 0 ? formatIsk(sold, 0) : <span className="text-text-dim">—</span>;
      },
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

function LegItems({
  leg,
  nameOf,
  cargoSet,
  rowOf,
  folded,
  onToggle,
  onCopy,
  tagSellNow,
  onEdit,
}: {
  leg: Planned;
  nameOf: (id: string) => string;
  cargoSet: boolean;
  rowOf: HaulingLoopResult['rowOf'];
  folded: ReadonlySet<LoopSection>;
  onToggle: (section: LoopSection) => void;
  onCopy: (text: string, list: CopiedList) => void;
  tagSellNow: boolean;
  onEdit: LineEdit;
}) {
  const { t } = useTranslation();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [widthRef, [cards = false]] = useElementNarrowerThan<HTMLDivElement>([ITEM_TABLE_MIN_REM]);
  const columns = useLoopLineColumns(leg.to, nameOf, rowOf, cards, tagSellNow, onEdit);
  const { bought, unticked, holds } = leg.plan;
  const buyRows = [...bought, ...unticked];
  const aboard = aboardOn(leg.plan);
  const toSell = aboard.filter((line) => line.sellAt === leg.to);
  const staying = aboard.filter((line) => line.sellAt !== leg.to);
  const openLine = [...aboard, ...unticked].find((line) => lineKey(line) === openKey);
  const openRow = openLine && rowOf(openLine);
  if (openKey !== null && !openRow) setOpenKey(null);
  const table = (section: LoopSection, label: string, rows: CarryLine[]) => (
    <DataTable
      label={label}
      columns={columns[section]}
      rows={byProfit(rows)}
      defaultSort={loopDefaultSort(section)}
      rowKey={lineKey}
      selectedRowKey={openKey}
      onRowClick={(line) => setOpenKey((open) => (open === lineKey(line) ? null : lineKey(line)))}
      stackLayout="dense"
      stacked={cards}
    />
  );
  const section = (
    id: LoopSection,
    title: string,
    meta: string,
    actions: ReactNode,
    body: ReactNode
  ) => (
    <CollapsiblePanel
      title={title}
      meta={meta}
      wrapMeta
      padded={false}
      actions={actions}
      expanded={!folded.has(id)}
      onToggle={() => onToggle(id)}
    >
      {body}
    </CollapsiblePanel>
  );
  const copyButton = (label: string, text: string, list: CopiedList) => (
    <Button size="sm" variant="ghost" onClick={() => onCopy(text, list)}>
      {label}
    </Button>
  );
  const buyMeta = [
    cargoSet &&
      holds.length > 0 &&
      t('market.hauling.loop.meta.free', {
        m3: formatTripM3(Math.max(0, holdsCapacityM3(holds) - holdsUsedM3(holds))),
      }),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div ref={widthRef} className="flex flex-col gap-4">
      {section(
        'buy',
        t('market.hauling.loop.sections.buy', { hub: nameOf(leg.from) }),
        buyMeta,
        bought.length > 0 &&
          copyButton(t('market.hauling.copyMultibuy'), multibuyText(byProfit(bought)), 'multibuy'),
        buyRows.length > 0 ? (
          <>
            <div className="flex items-center gap-2 border-b border-line bg-panel-2 px-3 py-1.5 text-xs text-text-dim tabular-nums">
              <label className={touchCheckboxLabelClassName}>
                <Checkbox
                  aria-label={t('market.hauling.selectAll')}
                  checked={unticked.length === 0}
                  onChange={(event) =>
                    onEdit(buyRows, event.target.checked ? null : { selected: false })
                  }
                />
              </label>
              {t('market.hauling.inTrip', { selected: bought.length, total: buyRows.length })}
            </div>
            {table('buy', t('market.hauling.loop.itemsLabel'), buyRows)}
          </>
        ) : (
          <p className="px-3 py-3 text-sm text-text-dim">
            {t('market.hauling.loop.nothingBought')}
          </p>
        )
      )}
      {toSell.length > 0 &&
        section(
          'sell',
          t('market.hauling.loop.sections.sell', { hub: nameOf(leg.to) }),
          t('market.hauling.loop.meta.sell', { count: toSell.length }),
          copyButton(
            t('market.hauling.copyMultisell'),
            multisellText(toSell.map((line) => ({ name: line.name, price: lineSellPrice(line) }))),
            'multisell'
          ),
          table('sell', t('market.hauling.loop.sellLabel'), toSell)
        )}
      {staying.length > 0 &&
        section(
          'stays',
          t('market.hauling.loop.sections.stays'),
          [
            t('market.hauling.loop.meta.items', { count: staying.length }),
            t('market.hauling.loop.meta.m3', { m3: formatTripM3(sumM3(staying)) }),
          ].join(' · '),
          null,
          table('stays', t('market.hauling.loop.staysLabel'), staying)
        )}
      <SlideOver
        open={openRow !== undefined}
        onClose={() => setOpenKey(null)}
        contentKey={openKey ?? undefined}
        title={openRow?.name ?? ''}
      >
        {openRow && openLine && (
          <HaulingItemDetail
            row={openRow}
            line={openLine}
            loadNote={loadNoteText(t, openLine, holds)}
            showTitle={false}
            laneActions={<HaulingItemActions row={openRow} />}
          />
        )}
      </SlideOver>
    </div>
  );
}

function LoopShell({
  cargoControl,
  meta,
  hiddenNote,
  children,
}: {
  cargoControl: ReactNode;
  meta?: ReactNode;
  hiddenNote: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Panel padded={false} title={t('market.hauling.loop.title')} meta={meta} actions={cargoControl}>
      {children}
      <div className="px-3 empty:hidden">{hiddenNote}</div>
    </Panel>
  );
}

function LoopReady({
  result,
  budgetSet,
  cargoSet,
  cargoControl,
  orderSlots,
  fill,
  editing,
  route,
  hiddenNote,
}: {
  result: HaulingLoopResult;
  budgetSet: boolean;
  cargoSet: boolean;
  cargoControl: ReactNode;
  orderSlots: OrderSlots | null;
  fill: LoopFill | null;
  editing: LoopEditing;
  route: LoopRoute;
  hiddenNote: ReactNode;
}) {
  const { t } = useTranslation();
  const { loop, hubOf, startHub, startSystemId, preference } = result;
  const homeName = useSystemName(startHub ? null : startSystemId);
  const nameOf = (id: string) => (id === HOME ? (homeName ?? '…') : (hubOf(id)?.systemName ?? id));
  const columns = useLegColumns(nameOf);
  const legs: Leg[] = (loop?.legs ?? []).map((leg, i) => ({ ...leg, n: i + 1 }));
  const firstCarrying = legs.find(hasCargo)?.n ?? null;
  const [pickedLeg, setPickedLeg] = useState<number | null>(null);
  const shownLeg = legs.some((l) => l.n === pickedLeg && hasCargo(l)) ? pickedLeg : firstCarrying;
  const selected = legs.find((l) => l.n === shownLeg);
  const { copied, flash } = useCopyFeedback<CopiedList | 'failed'>(2000);
  const [folded, setFolded] = useState<ReadonlySet<LoopSection>>(new Set());
  const [legsRef, [legCards = false]] = useElementNarrowerThan<HTMLDivElement>([LEG_TABLE_MIN_REM]);
  const toggleSection = (section: LoopSection) =>
    setFolded((current) => {
      const next = new Set(current);
      if (!next.delete(section)) next.add(section);
      return next;
    });

  const bindings = (Object.keys(BINDING_KEYS) as (keyof typeof BINDING_KEYS)[]).filter((binding) =>
    legs.some((l) => l.plan?.binding === binding)
  );
  const capped = bindings.includes('slots') || bindings.includes('budget');

  if (!loop || (firstCarrying === null && !capped)) {
    return (
      <LoopShell cargoControl={cargoControl} hiddenNote={hiddenNote}>
        <EmptyState
          title={t('market.hauling.loop.nothingTitle')}
          hint={t('market.hauling.loop.nothingHint')}
          action={
            editing.locked && (
              <Button onClick={editing.replan}>{t('market.hauling.loop.edited.replan')}</Button>
            )
          }
        />
      </LoopShell>
    );
  }

  async function copy(text: string, list: CopiedList) {
    try {
      await writeToClipboard(text);
      flash(list);
    } catch {
      flash('failed');
    }
  }
  const stops = loop.legs.slice(0, -1).map((leg) => {
    const hub = hubOf(leg.to)!;
    return { systemId: hub.systemId, stationId: hub.stationId };
  });
  const flyHref = routeStopsHref(startSystemId, stops, preference, true);
  const spend = legs.reduce((sum, l) => sum + (l.plan?.cost ?? 0), 0);
  const emptyJumps = legs.reduce((sum, l) => (l.plan === null ? sum + (l.jumps ?? 0) : sum), 0);
  const skippedLines = (['earnsLess', 'noRoute'] as const).flatMap((reason) => {
    const named = loop.skipped.filter((s) => s.reason === reason).map((s) => nameOf(s.hub));
    return named.length === 0
      ? []
      : [
          t(`market.hauling.loop.skipped.${reason}`, {
            count: named.length,
            hubs: named.join(', '),
          }),
        ];
  });
  const fillShown = fill !== null && (bindings.includes('slots') || fill.status !== 'off');
  const notes = [
    ...(result.located
      ? []
      : [t('market.hauling.loop.startUnknown', { hub: startHub?.systemName ?? '' })]),
    ...skippedLines,
    ...bindings.map((binding) => t(BINDING_KEYS[binding])),
    ...(budgetSet ? [t('market.hauling.loop.budgetNote')] : []),
  ];
  const other = editing.locked ? undefined : loop.alternative;
  const gain = other ? other.profit - loop.profit : 0;
  const offered = other !== undefined && (route.all || gain > 0);
  const change = (amount: number, per: 'jump' | 'total') =>
    t(`market.hauling.loop.allHubs.${amount >= 0 ? 'more' : 'less'}.${per}`, {
      isk: formatIsk(Math.abs(amount), 0),
    });
  const otherText =
    offered &&
    t(route.all ? 'market.hauling.loop.allHubs.best' : 'market.hauling.loop.allHubs.everyHub', {
      change: [
        other.iskPerJump !== null &&
          loop.iskPerJump !== null &&
          change(other.iskPerJump - loop.iskPerJump, 'jump'),
        change(gain, 'total'),
      ]
        .filter(Boolean)
        .join(', '),
    });

  return (
    <div ref={legsRef} className="flex flex-col gap-4">
      <LoopShell
        cargoControl={cargoControl}
        hiddenNote={hiddenNote}
        meta={t(route.all ? 'market.hauling.loop.everyHubOrder' : 'market.hauling.loop.bestOrder')}
      >
        <div className="px-3 py-3">
          <StatChips>
            <StatChip
              label={t('market.hauling.loop.chips.iskPerJump')}
              emphasis
              value={loop.iskPerJump === null ? '—' : formatIsk(loop.iskPerJump, 0)}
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
                  ? '—'
                  : emptyJumps > 0
                    ? t('market.hauling.loop.jumpsWithEmpty', {
                        jumps: formatCount(loop.jumps),
                        empty: formatCount(emptyJumps),
                      })
                    : formatCount(loop.jumps)
              }
            />
            {orderSlots && (
              <StatChip
                label={t('market.hauling.orderSlots')}
                value={slotsFreeText(t, orderSlots)}
              />
            )}
          </StatChips>
        </div>
        <DataTable
          label={t('market.hauling.loop.legsLabel')}
          columns={columns}
          rows={legs}
          rowKey={(l) => l.n}
          selectedRowKey={shownLeg}
          rowClickable={hasCargo}
          onRowClick={(l) => setPickedLeg(l.n)}
          rowClassName={(l) => (hasCargo(l) ? undefined : 'text-text-dim')}
          stacked={legCards}
          stackLayout="dense"
        />
        <div
          className={cx(
            'flex gap-3 border-t border-line px-3 py-2.5',
            legCards ? 'flex-col' : 'items-start'
          )}
        >
          {(notes.length > 0 || fillShown || editing.locked || otherText) && (
            <div className="flex flex-col gap-2">
              {notes.length > 0 && (
                <ul className="flex flex-col gap-1 text-xs text-text-dim">
                  {notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              )}
              {otherText && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-dim">
                  <span>{otherText}</span>
                  <Button size="sm" variant="ghost" onClick={() => route.set(!route.all)}>
                    {t(
                      route.all
                        ? 'market.hauling.loop.allHubs.useBest'
                        : 'market.hauling.loop.allHubs.include'
                    )}
                  </Button>
                </div>
              )}
              {editing.locked && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-dim">
                  {t('market.hauling.loop.edited.note')}
                  <Button size="sm" variant="ghost" onClick={editing.replan}>
                    {t('market.hauling.loop.edited.replan')}
                  </Button>
                </div>
              )}
              {fillShown && fill && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <label className={cx('flex items-center gap-2 text-sm', tappableRowClassName)}>
                    <Checkbox
                      checked={fill.status !== 'off'}
                      onChange={() => fill.set(fill.status === 'off')}
                    />
                    {t('market.hauling.loop.sellNowFill.label')}
                  </label>
                  {fill.status === 'loading' && (
                    <LiveNote as="span" className="text-xs text-text-dim">
                      {t('market.hauling.loop.sellNowFill.loading')}
                    </LiveNote>
                  )}
                  {fill.status === 'failed' && (
                    <>
                      <InlineError>{t('market.hauling.loop.sellNowFill.failed')}</InlineError>
                      <Button size="sm" variant="ghost" onClick={fill.retry}>
                        {t('common.retry')}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
          {firstCarrying !== null && (
            <Link
              to={flyHref}
              className={buttonClassName({
                variant: 'primary',
                size: 'sm',
                className: cx('shrink-0', legCards ? 'self-end' : 'ml-auto'),
              })}
            >
              {t('market.hauling.loop.fly')}
            </Link>
          )}
        </div>
      </LoopShell>
      {selected && hasCargo(selected) && (
        <LegItems
          key={selected.n}
          leg={selected}
          nameOf={nameOf}
          cargoSet={cargoSet}
          rowOf={result.rowOf}
          folded={folded}
          onToggle={toggleSection}
          onCopy={(text, list) => void copy(text, list)}
          tagSellNow={fill?.status === 'on'}
          onEdit={(lines, override) => editing.edit(selected.n - 1, lines, override)}
        />
      )}
      {copied === 'multibuy' && <Toast message={t('market.hauling.copied')} />}
      {copied === 'multisell' && <Toast message={t('market.hauling.multisellCopied')} />}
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
  orderSlots,
  fill,
  editing,
  route,
  hiddenNote,
}: {
  state: HaulingLoopState;
  refresh: () => void;
  budgetSet: boolean;
  cargoSet: boolean;
  cargoControl: ReactNode;
  orderSlots: OrderSlots | null;
  fill: LoopFill | null;
  editing: LoopEditing;
  route: LoopRoute;
  hiddenNote: ReactNode;
}) {
  const { t } = useTranslation();
  if (state.status === 'idle')
    return (
      <LoopShell cargoControl={cargoControl} hiddenNote={hiddenNote}>
        <EmptyState title={t('market.hauling.loop.pickTwo')} />
      </LoopShell>
    );
  if (state.status === 'error')
    return (
      <LoopShell cargoControl={cargoControl} hiddenNote={hiddenNote}>
        <EmptyState
          title={t('market.hauling.errorTitle')}
          hint={t('market.hauling.errorHint')}
          action={<Button onClick={refresh}>{t('market.hauling.retry')}</Button>}
        />
      </LoopShell>
    );
  if (state.status === 'loading') {
    const text = t('market.hauling.loop.scanning', {
      done: Math.floor(state.done),
      total: state.total,
    });
    return (
      <LoopShell cargoControl={cargoControl} hiddenNote={hiddenNote}>
        <div className="flex flex-col gap-2 px-3 py-6">
          <LiveStatus>{text}</LiveStatus>
          <span className="text-sm text-text-dim">{text}</span>
          <ProgressBar label={text} value={state.done} max={state.total} decorative />
        </div>
      </LoopShell>
    );
  }
  return (
    <LoopReady
      key={state.loop?.legs.map((leg) => leg.from).join('>') ?? ''}
      result={state}
      budgetSet={budgetSet}
      cargoSet={cargoSet}
      cargoControl={cargoControl}
      orderSlots={orderSlots}
      fill={fill}
      editing={editing}
      route={route}
      hiddenNote={hiddenNote}
    />
  );
}
