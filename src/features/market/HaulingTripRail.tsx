import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, LiveStatus, Panel, ProgressBar, Spinner } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import {
  focusRingClassName,
  inlineLinkClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import { FILL_BATCH_CAP, type HaulingFillStopReason } from '@/engine/market/haulingFillStop';
import { holdsCapacityM3, holdsUsedM3, type TripPlan } from '@/engine/market/haulingPlan';
import { JumpsLink } from '@/features/route/JumpsLink';
import { ROUTE_PREFERENCE_LABEL_KEYS } from '@/features/route/routePreferences';
import { formatCount } from '@/lib/formatCount';
import { formatIsk, formatIskCompactSigned } from '@/lib/isk';
import { useStickyClearance } from '@/lib/useStickyClearance';
import { BINDING_KEYS, formatTripM3, shownUsedM3, slotsFreeText } from './format';
import type { OrderSlots } from './useOrderSlots';
import { HaulingHoldMeters } from './HaulingHoldMeters';
import { HaulingSlotCountEdit } from './HaulingSlotCountEdit';
import { IskDelta } from '@/components/ui/IskDelta';
import { iskTone, signedIsk } from '@/lib/signedIsk';
import { Well } from '@/components/ui/Well';
import type { HaulingFillScanState } from './useHaulingFillScan';
import { useHubJumps } from './useHubJumps';

const isk = (value: number) => formatIsk(value, 0);
const signed = (value: number) => signedIsk(value, 0);

export interface HaulingTripRailProps {
  detail?: ReactNode | null;
  onBack?: () => void;
  trip: ReactNode;
  footer: ReactNode;
  detailKey?: string | number;
}

export function HaulingTripRail({
  detail = null,
  onBack,
  trip,
  footer,
  detailKey,
}: HaulingTripRailProps) {
  const { t } = useTranslation();
  const showingDetail = detail !== null;
  const bodyRef = useRef<HTMLDivElement>(null);
  const wasShowingDetail = useRef(showingDetail);

  useEffect(() => {
    const body = bodyRef.current;
    const leftDetail = wasShowingDetail.current && !showingDetail;
    wasShowingDetail.current = showingDetail;
    if (!body) return;
    body.scrollTop = 0;
    const active = document.activeElement;
    if (leftDetail && (!active || active === document.body || !active.isConnected)) {
      body.focus({ preventScroll: true });
    }
  }, [showingDetail, detailKey]);

  return (
    <Panel
      padded={false}
      fill
      title={showingDetail ? undefined : t('market.hauling.rail.title')}
      leading={
        showingDetail ? (
          <button
            type="button"
            onClick={onBack}
            className={`${inlineLinkClassName} ${tappableRowClassName} inline-flex items-center gap-1 px-2 text-sm`}
          >
            <Icon.Back aria-hidden="true" size={Icon.ICON_SIZE.sm} />
            {t('market.hauling.rail.title')}
          </button>
        ) : undefined
      }
      className="sticky top-4 flex max-h-[calc(100dvh-2rem)] flex-col self-start"
    >
      <div ref={bodyRef} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto p-3 outline-none">
        {showingDetail ? detail : trip}
      </div>
      <div className="shrink-0 border-t border-line p-3">{footer}</div>
    </Panel>
  );
}

export interface HaulingTripSummaryProps {
  plan: TripPlan;
  cargoSet: boolean;
  laneLabel: string | null;
  fromSystemId: number | null;
  toSystemId: number | null;
  cargoControl: ReactNode;
  cargoValueAfterFill: number | null;
  freeM3: number;
  orderSlots: OrderSlots | null;
  actualFreeSlots?: number;
  onSlotLimit?: (slots: number) => void;
}

function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 text-sm tabular-nums">
      <dt className="text-text-dim">{label}</dt>
      <dd className="ml-auto text-right">{children}</dd>
    </div>
  );
}

export function HaulingTripSummary({
  plan,
  cargoSet,
  laneLabel,
  fromSystemId,
  toSystemId,
  cargoControl,
  cargoValueAfterFill,
  freeM3,
  orderSlots,
  actualFreeSlots,
  onSlotLimit,
}: HaulingTripSummaryProps) {
  const { t } = useTranslation();
  const jumps = useHubJumps(fromSystemId, toSystemId);
  const { profit, cost } = plan.totals;
  const holds = cargoSet ? plan.holds : [];
  const capacityM3 = holdsCapacityM3(holds);
  const usedM3 = holdsUsedM3(holds);
  const knownJumps = jumps.status === 'known' && jumps.jumps > 0 ? jumps : null;

  const jumpsText = knownJumps
    ? t('market.hauling.rail.jumps', {
        count: knownJumps.jumps,
        preference: t(ROUTE_PREFERENCE_LABEL_KEYS[knownJumps.preference]),
      })
    : null;

  return (
    <div className="flex flex-col gap-4">
      {laneLabel !== null && (
        <p className="text-xs text-text-dim">
          {jumpsText && toSystemId !== null ? (
            <>
              {t('market.hauling.rail.laneLead', { lane: laneLabel })}
              <JumpsLink
                systemId={toSystemId}
                fromId={fromSystemId}
                preference={knownJumps?.preference}
              >
                {jumpsText}
              </JumpsLink>
            </>
          ) : (
            laneLabel
          )}
        </p>
      )}

      <div className="flex flex-col gap-1">
        {cargoControl}
        <span className="flex flex-col text-xs text-text-dim tabular-nums">
          <span>
            {t('market.hauling.rail.cargoValue')} <b className="text-text">{isk(cost)}</b>
          </span>
          {cargoValueAfterFill !== null && isk(cargoValueAfterFill) !== isk(cost) && (
            <span>
              {t('market.hauling.rail.cargoValueAfter', { value: isk(cargoValueAfterFill) })}
            </span>
          )}
        </span>
      </div>

      {holds.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-3xl leading-none font-semibold tabular-nums">
            {t('market.hauling.rail.m3', { m3: formatTripM3(freeM3) })}{' '}
            <span className="text-base font-normal text-text-dim">
              {t('market.hauling.rail.freeWord')}
            </span>
          </span>
          {holds.length === 1 && holds[0]!.kind === 'general' ? (
            <ProgressBar
              label={t('market.hauling.rail.holdLabel')}
              value={usedM3}
              max={capacityM3}
              size="md"
            />
          ) : (
            <HaulingHoldMeters holds={holds} />
          )}
          <span className="text-xs text-text-dim tabular-nums">
            {t('market.hauling.rail.used', {
              used: formatTripM3(shownUsedM3(holds)),
              total: formatTripM3(capacityM3),
            })}
          </span>
        </div>
      ) : (
        <p className="text-xs text-text-dim">{t('market.hauling.cargo.tip')}</p>
      )}

      <dl className="flex flex-col gap-1 border-t border-line pt-3">
        <SummaryRow label={t('market.hauling.rail.profit')}>
          <IskDelta amount={profit} decimals={0} className="font-semibold" />
        </SummaryRow>
        <SummaryRow label={t('market.hauling.rail.spend')}>{isk(cost)}</SummaryRow>
        {knownJumps && (
          <SummaryRow label={t('market.hauling.rail.perJump', { jumps: knownJumps.jumps })}>
            {signed(profit / knownJumps.jumps)}
          </SummaryRow>
        )}
        {orderSlots && (
          <SummaryRow label={t('market.hauling.orderSlots')}>
            {onSlotLimit ? (
              <>
                <HaulingSlotCountEdit value={orderSlots.free} onCommit={onSlotLimit} />{' '}
                {t('market.hauling.slotsFreeOf', { total: formatCount(orderSlots.total) })}
              </>
            ) : (
              slotsFreeText(t, orderSlots)
            )}
          </SummaryRow>
        )}
      </dl>

      {plan.binding !== null && (
        <p className="text-xs text-text-dim">{t(BINDING_KEYS[plan.binding])}</p>
      )}
      {orderSlots && actualFreeSlots !== undefined && orderSlots.free > actualFreeSlots && (
        <p className="text-xs text-text-dim">
          {t('market.hauling.slotsPlanningMore', { free: formatCount(actualFreeSlots) })}
        </p>
      )}
    </div>
  );
}

export interface HaulingFillItem {
  typeId: number;
  name: string;
  categoryName: string;
  quantity: number;
  volumeM3: number;
  cost: number;
  profit: number;
}

export type HaulingFillStatus = HaulingFillScanState['status'];

const STOP_KEYS = {
  full: 'market.hauling.fill.stopped.full',
  'nothing-left': 'market.hauling.fill.stopped.nothingLeft',
  'no-gain': 'market.hauling.fill.stopped.noGain',
  budget: 'market.hauling.fill.stopped.budget',
  'batch-cap': 'market.hauling.fill.stopped.batchCap',
  stopped: 'market.hauling.fill.stopped.byYou',
} as const satisfies Record<HaulingFillStopReason, string>;
const UNDER_MAX_PRICE_KEYS = {
  'nothing-left': 'market.hauling.fill.stopped.nothingLeftUnderMax',
  'no-gain': 'market.hauling.fill.stopped.noGainUnderMax',
} as const satisfies Partial<Record<HaulingFillStopReason, string>>;

export interface HaulingFillListProps {
  freeM3: number;
  status: HaulingFillStatus;
  batch: number;
  runningFreeM3: number | null;
  progressText?: string;
  reason: HaulingFillStopReason | null;
  underMaxPrice: boolean;
  leftM3: number;
  canFindMore: boolean;
  added: { count: number; volumeM3: number } | null;
  items: readonly HaulingFillItem[];
  ticked: ReadonlySet<number>;
  onToggle: (typeId: number, ticked: boolean) => void;
  onFind: () => void;
  onFindInstant?: () => void;
  onMore: () => void;
  onStop: () => void;
  onAdd: () => void;
  tickedTotals: { count: number; volumeM3: number; cost: number; profit: number };
  holdAfter: { usedM3: number; capacityM3: number; freeM3: number } | null;
}

function FillRow({
  item,
  ticked,
  onToggle,
}: {
  item: HaulingFillItem;
  ticked: boolean;
  onToggle: HaulingFillListProps['onToggle'];
}) {
  const { t } = useTranslation();
  const nameId = useId();
  return (
    <li className="border-t border-line/60">
      <label
        className={`flex cursor-pointer items-center gap-2 py-1 text-xs tabular-nums ${tappableRowClassName}`}
      >
        <Checkbox
          aria-labelledby={nameId}
          checked={ticked}
          onChange={(event) => onToggle(item.typeId, event.target.checked)}
        />
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span id={nameId} className="line-clamp-2 break-words">
            {item.name}
          </span>
          <span className="flex min-w-0 gap-1 text-text-dim">
            <span className="shrink-0">
              {t('market.hauling.rail.m3', { m3: formatTripM3(item.volumeM3) })}
            </span>
            {item.categoryName && <span className="truncate">· {item.categoryName}</span>}
          </span>
        </span>
        <IskDelta amount={item.profit} decimals={0} className="shrink-0" />
      </label>
    </li>
  );
}

function FindInstantButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <Button className="w-full" onClick={onClick}>
      {t('market.hauling.fill.findInstant')}
    </Button>
  );
}

export function HaulingFillList({
  freeM3,
  status,
  batch,
  runningFreeM3,
  progressText,
  reason,
  underMaxPrice,
  leftM3,
  canFindMore,
  added,
  items,
  ticked,
  onToggle,
  onFind,
  onFindInstant,
  onMore,
  onStop,
  onAdd,
  tickedTotals,
  holdAfter,
}: HaulingFillListProps) {
  const { t } = useTranslation();
  const addDetailId = useId();
  const endRef = useRef<HTMLDivElement>(null);
  const outcomeRef = useRef<HTMLParagraphElement>(null);
  const ran = useRef(false);
  useEffect(() => {
    if (status === 'loading') ran.current = true;
    else if (ran.current) {
      ran.current = false;
      endRef.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [status]);
  useEffect(() => {
    if (added !== null) outcomeRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [added]);

  let outcome: string | null = null;
  if ((status === 'ready' || status === 'error') && added !== null) {
    outcome = t('market.hauling.fill.added', {
      count: added.count,
      m3: formatTripM3(added.volumeM3),
      free: formatTripM3(freeM3),
    });
  } else if (status === 'ready' && reason !== null) {
    const key =
      underMaxPrice && (reason === 'nothing-left' || reason === 'no-gain')
        ? UNDER_MAX_PRICE_KEYS[reason]
        : STOP_KEYS[reason];
    outcome = t(key, { m3: formatTripM3(leftM3), count: FILL_BATCH_CAP });
  }

  let body: ReactNode;
  if (status === 'idle') {
    body = (
      <>
        <Button className="w-full" onClick={onFind}>
          {t('market.hauling.fill.find')}
        </Button>
        <p className="text-xs text-text-dim">
          {t('market.hauling.fill.findNote', { m3: formatTripM3(freeM3) })}
        </p>
        {onFindInstant && (
          <>
            <FindInstantButton onClick={onFindInstant} />
            <p className="text-xs text-text-dim">{t('market.hauling.fill.findInstantNote')}</p>
          </>
        )}
      </>
    );
  } else if (status === 'loading') {
    const running = t('market.hauling.fill.running', {
      batch,
      m3: formatTripM3(runningFreeM3 ?? freeM3),
    });
    body = (
      <div className="flex flex-col gap-1 text-xs text-text-dim">
        <div className="flex items-center gap-2">
          <Spinner size="sm" label={running} />
          <span aria-hidden="true" className="min-w-0 flex-1 tabular-nums">
            {running}
          </span>
          <Button onClick={onStop}>{t('market.hauling.fill.stop')}</Button>
        </div>
        {progressText && <span aria-hidden="true">{progressText}</span>}
      </div>
    );
  } else {
    body = (
      <>
        {status === 'error' && (
          <Well tone="warning" role="alert" className="flex flex-col gap-2 text-xs">
            <p className="text-warning">{t('market.hauling.fill.error')}</p>
            <Button size="sm" className="self-start" onClick={onMore}>
              {t('market.hauling.retry')}
            </Button>
          </Well>
        )}
        {items.length > 0 && (
          <>
            <ul aria-label={t('market.hauling.fill.listLabel')} className="flex flex-col">
              {items.map((item) => (
                <FillRow
                  key={item.typeId}
                  item={item}
                  ticked={ticked.has(item.typeId)}
                  onToggle={onToggle}
                />
              ))}
            </ul>
            <div className="flex flex-col gap-1">
              <Button
                className="w-full"
                aria-disabled={tickedTotals.count === 0 || undefined}
                onClick={onAdd}
                aria-describedby={addDetailId}
              >
                {t('market.hauling.fill.add', {
                  count: tickedTotals.count,
                  m3: formatTripM3(tickedTotals.volumeM3),
                })}
              </Button>
              <p id={addDetailId} className="text-center text-xs text-text-dim tabular-nums">
                {t('market.hauling.fill.addDetail', {
                  spend: isk(tickedTotals.cost),
                  profit: signed(tickedTotals.profit),
                })}
              </p>
            </div>
            {holdAfter && (
              <p className="text-xs text-text-dim tabular-nums">
                {t('market.hauling.fill.holdAfter', {
                  used: formatTripM3(holdAfter.usedM3),
                  total: formatTripM3(holdAfter.capacityM3),
                  free: formatTripM3(holdAfter.freeM3),
                })}
              </p>
            )}
          </>
        )}
        {outcome && (
          <p ref={outcomeRef} className="text-xs text-text-dim tabular-nums">
            {outcome}
          </p>
        )}
        {canFindMore && (
          <Button className="w-full" onClick={onMore}>
            {t('market.hauling.fill.more')}
          </Button>
        )}
        {onFindInstant && <FindInstantButton onClick={onFindInstant} />}
        <div ref={endRef} aria-hidden="true" className="-mt-2" />
      </>
    );
  }

  return (
    <section className="flex flex-col gap-2 border border-line bg-panel-2 p-3">
      <h3 className="text-sm font-semibold">{t('market.hauling.fill.title')}</h3>
      <LiveStatus>{outcome}</LiveStatus>
      {body}
    </section>
  );
}

export interface HaulingTripBarProps {
  freeM3: number | null;
  profit: number;
  onOpenTrip: () => void;
  copyButton: ReactNode;
}

export function HaulingTripBar({ freeM3, profit, onOpenTrip, copyButton }: HaulingTripBarProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useStickyClearance(ref, 'hauling-trip-bar');
  const profitText = formatIskCompactSigned(profit);
  return (
    <div
      ref={ref}
      role="region"
      aria-label={t('market.hauling.rail.title')}
      className="sticky bottom-[var(--bottom-action-clearance)] z-30 flex items-center gap-2 rounded-xs border border-line-bright bg-panel p-2 shadow-lg md:bottom-[env(safe-area-inset-bottom)]"
    >
      <button
        type="button"
        onClick={onOpenTrip}
        className={`flex min-w-0 flex-1 flex-col items-start rounded-xs px-1 text-left ${tappableRowClassName} ${focusRingClassName}`}
      >
        <span className="max-w-full truncate text-sm font-semibold whitespace-nowrap tabular-nums">
          {freeM3 !== null && (
            <>{t('market.hauling.tripBar.free', { m3: formatTripM3(freeM3) })} · </>
          )}
          <span className={iskTone(profit, 0)}>{profitText}</span>
        </span>
        <span className="text-xs text-accent">{t('market.hauling.tripBar.details')}</span>
      </button>
      {copyButton}
    </div>
  );
}
