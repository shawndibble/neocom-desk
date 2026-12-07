import { fixed1 } from '@/lib/fixedFormat';
import { arriveBy } from '@/engine/route/arriveBy';
import type { JumpDriveOptions, JumpHop, JumpStart } from '@/engine/route/jumpLegs';
import { HintText } from '@/components/ui/HintText';
import { eveTimeOfDay } from '@/lib/eveTime';
import { formatTimeOfDay } from '@/lib/timestamp';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { JumpWayFacts } from '@/engine/route/jumpLegs';
import { Caret, LiveNote, textActionClassName } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import {
  focusRingInsetClassName,
  inlineLinkClassName,
  rowInteractiveClassName,
} from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { formatCountdown, formatDuration } from '@/lib/duration';
import { useIsPhone } from '@/lib/useIsPhone';
import type { RouteHolesState } from '@/features/route/useRouteHoles';
import type { RouteSafetyLeg, RouteSafetyWay } from './useRouteSafety';
import { useTripFuelCost, type TripFuelInput } from './TripFuel';
import { formatNumber } from '@/lib/numberLocale';

const waysListClassName = 'grid gap-1.5 @xl:grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-1';

const badgeClassName = 'rounded-xs px-1 text-[0.6875rem] tracking-widest text-text-dim uppercase';

function Dot() {
  return (
    <span aria-hidden="true" className="text-text-faint">
      ·
    </span>
  );
}

function DotLine({ items }: { items: readonly ReactNode[] }) {
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-text-dim">
      {items.map((item, index) => (
        <span key={index} className="inline-flex gap-1.5 whitespace-nowrap">
          {item}
          {index < items.length - 1 && <Dot />}
        </span>
      ))}
    </p>
  );
}

interface Cost {
  key: string;
  label: string;
  value: ReactNode;
  hint?: string;
}

function CostLine({ costs }: { costs: readonly Cost[] }) {
  return (
    <dl className="flex flex-wrap items-center gap-x-1.5 text-sm text-text-dim">
      {costs.map(({ key, label, value, hint }) => (
        <div
          key={key}
          className="whitespace-nowrap not-last:after:ml-1.5 not-last:after:text-text-faint not-last:after:content-['·']"
        >
          <dt className="inline">{label}</dt>{' '}
          <dd
            className={cx(
              'inline font-semibold text-text tabular-nums',
              hint && 'pointer-events-auto'
            )}
          >
            {hint ? <HintText content={hint}>{value}</HintText> : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function driveCost(t: TFunction, jump: JumpWayFacts): Cost {
  return {
    key: 'drive',
    label: t('travel.summary.driveLabel'),
    value: t('travel.jumpDrive.driveValue', {
      jumps: formatNumber(jump.jumps),
      ly: fixed1(jump.totalLy),
    }),
  };
}

function fuelCost(t: TFunction, jump: JumpWayFacts): Cost {
  return {
    key: 'fuel',
    label: t('travel.summary.fuelLabel'),
    value: t('travel.jumpDrive.fuelValue', { count: jump.fuel, fuel: formatNumber(jump.fuel) }),
  };
}

function arriveCost(t: TFunction, jump: JumpWayFacts): Cost {
  return {
    key: 'arrive',
    label: t('travel.summary.arriveLabel'),
    value: t('travel.jumpDrive.arriveValue', {
      time: formatDuration(Math.round(jump.arriveMinutes) * 60),
    }),
  };
}

export interface ArriveByInput {
  hops: readonly JumpHop[];
  drive: Pick<JumpDriveOptions, 'fuelPerLy' | 'distanceFactor'>;
  start: JumpStart | null;
  arriveAt: number;
  now: number;
}

const NO_FATIGUE: JumpStart = { fatigueMinutes: 0, cooldownMinutes: 0 };

function fatigueText(minutes: number): string {
  return formatDuration(Math.round(minutes) * 60);
}

function useArriveByCost(input: ArriveByInput | undefined): Cost | null {
  const { t } = useTranslation();
  const hopKey = input?.hops.map((hop) => (hop.kind === 'jump' ? hop.distanceLy : 0)).join(',');
  const result = useMemo(
    () =>
      input
        ? arriveBy(input.hops, input.drive, input.start ?? NO_FATIGUE, input.now, input.arriveAt)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hopKey, input?.drive, input?.start, input?.arriveAt, input?.now]
  );
  if (!input || !result) return null;
  const { start, arriveAt } = input;
  const assumes = start === null ? ` ${t('travel.jumpDrive.arriveByAssumesNone')}` : '';
  const label = t('travel.jumpDrive.arriveBy');
  if (result.leaveBy === null || result.nowMarginMinutes < 0) {
    const late = Math.max(1, Math.round(-result.nowMarginMinutes));
    return {
      key: 'arriveBy',
      label,
      value: t('travel.jumpDrive.arriveByLate', {
        arrive: eveTimeOfDay(result.nowArrives),
        late: formatDuration(late * 60),
      }),
      hint:
        t('travel.jumpDrive.arriveByLateTip', {
          target: eveTimeOfDay(arriveAt),
          fatigue: fatigueText(result.fatigueNow),
        }) + assumes,
    };
  }
  const early = Math.max(0, Math.round(result.nowMarginMinutes));
  return {
    key: 'arriveBy',
    label,
    value: t('travel.jumpDrive.arriveByLeave', { time: eveTimeOfDay(result.leaveBy) }),
    hint:
      t('travel.jumpDrive.arriveByTip', {
        eve: eveTimeOfDay(result.leaveBy),
        local: formatTimeOfDay(new Date(result.leaveBy)),
        arrive: eveTimeOfDay(result.nowArrives),
        early: formatDuration(early * 60),
        fatigueNow: fatigueText(result.fatigueNow),
        fatigueLater: fatigueText(result.fatigueAtLeaveBy ?? result.fatigueNow),
      }) + assumes,
  };
}

export function TripJumpTotals({
  jump,
  arrive,
  fuel,
  hideFuel = false,
  arriveOnly = false,
}: {
  jump: JumpWayFacts;
  arrive?: ArriveByInput;
  fuel?: TripFuelInput;
  hideFuel?: boolean;
  arriveOnly?: boolean;
}) {
  const { t } = useTranslation();
  const arriveCostItem = useArriveByCost(arrive);
  const named = useTripFuelCost(t, jump.fuel, hideFuel ? undefined : fuel);
  const costs = [
    ...(arriveOnly ? [] : hideFuel ? [] : [{ ...fuelCost(t, jump), ...named }]),
    ...(arriveOnly ? [] : [arriveCost(t, jump)]),
    ...(arriveCostItem ? [arriveCostItem] : []),
  ];
  return costs.length > 0 ? <CostLine costs={costs} /> : null;
}

function wayCosts(t: TFunction, way: RouteSafetyWay): Cost[] {
  const { jump, holes, bridges, summary } = way;
  if (!summary || (!jump && holes.length === 0 && bridges.length === 0)) return [];
  const byGate = summary.jumps - holes.length - bridges.length - (jump?.jumps ?? 0);
  return [
    { key: 'gate', label: t('travel.summary.byGateLabel'), value: formatNumber(byGate) },
    ...(jump ? [driveCost(t, jump)] : []),
    ...(holes.length > 0
      ? [{ key: 'hole', label: t('travel.summary.holesLabel'), value: formatNumber(holes.length) }]
      : []),
    ...(bridges.length > 0
      ? [
          {
            key: 'bridge',
            label: t('travel.summary.bridgesLabel'),
            value: formatNumber(bridges.length),
          },
        ]
      : []),
    ...(jump ? [fuelCost(t, jump), arriveCost(t, jump)] : []),
  ];
}

function InUseCosts({
  way,
  startNote,
  fuel,
  children,
}: {
  way: RouteSafetyWay;
  startNote?: string;
  fuel?: TripFuelInput;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const named = useTripFuelCost(t, way.jump?.fuel ?? 0, way.jump ? fuel : undefined);
  const costs = wayCosts(t, way).map((cost) =>
    cost.key === 'fuel' ? { ...cost, ...named } : cost
  );
  return (
    <>
      {costs.length > 0 && <CostLine costs={costs} />}
      {children}
      {way.jump && startNote && <p className="text-sm text-text-dim">{startNote}</p>}
    </>
  );
}

function useWayLabel() {
  const { t } = useTranslation();
  return (way: RouteSafetyWay) =>
    way.kind === 'hole'
      ? t('travel.ways.kind.hole', {
          hub: t(`travel.thera.hub.${way.holes[0]?.hole.hub ?? 'thera'}`),
        })
      : t(`travel.ways.kind.${way.kind}`);
}

function WayBox({
  way,
  number,
  to,
  nameOf,
  now,
  startNote,
  fuel,
  onUse,
}: {
  way: RouteSafetyWay;
  number: number;
  to: string;
  nameOf: (systemId: number) => string;
  now: number;
  startNote?: string;
  fuel?: TripFuelInput;
  onUse: (pin: string | null) => void;
}) {
  const { t } = useTranslation();
  const label = useWayLabel()(way);
  const { summary } = way;
  const facts: string[] = [];
  const { jump } = way;
  if (jump) {
    facts.push(
      t('travel.jumpDrive.wayFatigue', {
        time: formatDuration(Math.round(jump.fatigueMinutes) * 60),
      })
    );
  }
  if (summary) {
    if (summary.lowestSecurity !== null) {
      facts.push(t('travel.summary.lowest', { security: fixed1(summary.lowestSecurity) }));
    }
    facts.push(t('travel.ways.lowsec', { count: summary.lowsec }));
    facts.push(t('travel.ways.nullsec', { count: summary.nullsec }));
    if (summary.chokepoints.length > 0) {
      facts.push(t('travel.ways.passes', { names: summary.chokepoints.join(', ') }));
    }
  }
  const canUse = !way.inUse && summary !== null;

  return (
    <li
      className={cx(
        'relative rounded-xs border border-line px-2 py-1.5',
        way.inUse && 'border-l-2 border-l-accent bg-panel-2'
      )}
    >
      {canUse && (
        <button
          type="button"
          className={cx(
            'absolute inset-0 cursor-pointer rounded-xs',
            rowInteractiveClassName,
            focusRingInsetClassName
          )}
          aria-label={t('travel.ways.useLabel', { way: label, number })}
          onClick={() => onUse(way.pin)}
        />
      )}
      <div className="pointer-events-none relative">
        <div className="flex items-baseline gap-2">
          <span className="font-semibold">{label}</span>
          {way.inUse && <span className={badgeClassName}>{t('travel.ways.inUse')}</span>}
          <span className="ml-auto tabular-nums">
            {summary
              ? t('travel.legs.jumps', { count: summary.jumps })
              : t('travel.ways.noRoute', { to })}
          </span>
        </div>
        {way.inUse ? (
          <InUseCosts way={way} startNote={startNote} fuel={fuel}>
            {facts.length > 0 && <DotLine items={facts} />}
          </InUseCosts>
        ) : (
          <>
            {jump && <CostLine costs={[driveCost(t, jump), fuelCost(t, jump)]} />}
            {facts.length > 0 && <DotLine items={facts} />}
          </>
        )}
        {way.bridges.map(({ from, to: bridgeTo, gate }) => (
          <p
            key={`bridge-${from}-${bridgeTo}`}
            className="flex flex-wrap items-center gap-x-1.5 text-sm text-text-dim"
          >
            <Icon.BridgeHop size={Icon.ICON_SIZE.sm} aria-hidden="true" />
            <span>{t('travel.ways.bridge', { from: nameOf(from), to: nameOf(bridgeTo) })}</span>
            {gate.name !== '' && (
              <>
                <Dot />
                <span className="min-w-0 truncate">{gate.name}</span>
              </>
            )}
          </p>
        ))}
        {way.holes.map(({ from, to: holeTo, hole }) => (
          <p
            key={`${from}-${holeTo}`}
            className="flex flex-wrap items-center gap-x-1.5 text-sm text-text-dim"
          >
            <Icon.WormholeHop size={Icon.ICON_SIZE.sm} aria-hidden="true" />
            <span>{t('travel.ways.hole', { from: nameOf(from), to: nameOf(holeTo) })}</span>
            {hole.maxShipSize && (
              <>
                <Dot />
                <span>
                  {t('travel.holes.fits', { size: t(`travel.thera.size.${hole.maxShipSize}`) })}
                </span>
              </>
            )}
            <Dot />
            <span className="tabular-nums">
              {t('travel.thera.lifeLeft', {
                time: formatCountdown(Math.max(0, hole.expiresAt - now) / 1000),
              })}
            </span>
          </p>
        ))}
      </div>
    </li>
  );
}

export interface LegWaysProps {
  leg: RouteSafetyLeg;
  number: number;
  multiStop: boolean;
  nameOf: (systemId: number) => string;
  now: number;
  holes: RouteHolesState['kind'];
  bridges: 'off' | 'none' | 'known';
  onSetUpBridges: (mode: 'search' | 'paste') => void;
  startNote?: string;
  fuel?: TripFuelInput;
  onUse: (pin: string | null) => void;
}

function BridgeSetupBox({ onSetUpBridges }: Pick<LegWaysProps, 'onSetUpBridges'>) {
  const { t } = useTranslation();
  return (
    <li className="rounded-xs border border-dashed border-line px-2 py-1.5">
      <div className="flex items-baseline gap-2">
        <span className="font-semibold">{t('travel.ways.kind.ansiblex')}</span>
        <span className="ml-auto text-text-dim">{t('travel.ways.noBridges')}</span>
      </div>
      <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-text-dim">
        <button
          type="button"
          className={inlineLinkClassName}
          onClick={() => onSetUpBridges('search')}
        >
          {t('travel.ways.findBridges')}
        </button>
        <span>{t('travel.ways.or')}</span>
        <button
          type="button"
          className={inlineLinkClassName}
          onClick={() => onSetUpBridges('paste')}
        >
          {t('travel.ways.pasteBridges')}
        </button>
      </p>
    </li>
  );
}

function LegWaysPanel({
  leg,
  number,
  multiStop,
  nameOf,
  now,
  holes,
  bridges,
  onSetUpBridges,
  startNote,
  fuel,
  onUse,
  phone,
}: LegWaysProps & { phone?: { open: boolean; onToggle: () => void } }) {
  const { t } = useTranslation();
  const ends = { number, from: nameOf(leg.from), to: nameOf(leg.to) };
  const showOthers = !phone || phone.open;
  const box = (way: RouteSafetyWay) => (
    <WayBox
      key={`${way.kind}-${way.pin ?? ''}`}
      way={way}
      number={number}
      to={ends.to}
      nameOf={nameOf}
      now={now}
      startNote={startNote}
      fuel={fuel}
      onUse={onUse}
    />
  );
  const others = (
    <>
      {leg.ways.filter((way) => !way.inUse).map(box)}
      {bridges === 'none' && <BridgeSetupBox onSetUpBridges={onSetUpBridges} />}
    </>
  );
  return (
    <section aria-label={t('travel.ways.label', { number })} className="space-y-1.5">
      <h3 className={eyebrowClassName}>
        {multiStop ? t('travel.ways.title', ends) : t('travel.ways.titleRoute', ends)}
      </h3>
      <ul className={waysListClassName}>
        {leg.ways.filter((way) => way.inUse).map(box)}
        {!phone && others}
      </ul>
      {phone && (
        <>
          <PhoneLine
            leg={leg}
            number={number}
            nameOf={nameOf}
            open={phone.open}
            onToggle={phone.onToggle}
          />
          {phone.open && <ul className={waysListClassName}>{others}</ul>}
        </>
      )}
      {showOthers && holes === 'off' && (
        <p className="text-sm text-text-dim">{t('travel.ways.holesHint')}</p>
      )}
    </section>
  );
}

function PhoneLine({
  leg,
  number,
  nameOf,
  open,
  onToggle,
}: {
  leg: RouteSafetyLeg;
  number: number;
  nameOf: (systemId: number) => string;
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const label = useWayLabel();
  const way = leg.ways.find((candidate) => !candidate.inUse) ?? leg.ways[0];
  if (!way) return null;
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={t('travel.ways.phoneToggle', { number })}
      onClick={onToggle}
      className={cx(
        'flex min-h-9 w-full items-center gap-1.5 rounded-xs text-left text-sm text-text-dim',
        rowInteractiveClassName,
        focusRingInsetClassName
      )}
    >
      <Caret expanded={open} />
      <span className="font-semibold text-text">{label(way)}</span>
      <Dot />
      <span className="tabular-nums">
        {way.summary
          ? t('travel.ways.phoneJumps', { count: way.summary.jumps })
          : t('travel.ways.noRoute', { to: nameOf(leg.to) })}
      </span>
      <span className={textActionClassName('ml-auto min-h-0')}>
        {open ? t('travel.ways.hide') : t('travel.ways.compare')}
      </span>
    </button>
  );
}

export function LegBody({ children, ...props }: LegWaysProps & { children: ReactNode }) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const [open, setOpen] = useState(false);
  const { leg, holes, bridges, nameOf } = props;
  const showWays = leg.ways.length > 1 || bridges === 'none';
  const lone = showWays ? undefined : leg.ways.find((way) => way.inUse);
  const noteKey =
    leg.pinNote === 'no-list' ? (holes === 'loading' ? null : `no-list-${holes}`) : leg.pinNote;
  const note =
    noteKey === null
      ? null
      : t(`travel.ways.pinNote.${noteKey}`, {
          to: nameOf(leg.to),
          hub: t(`travel.thera.hub.${leg.pin === 'turnur' ? 'turnur' : 'thera'}`),
        });
  return (
    <div className="space-y-2">
      {note && <LiveNote className="text-sm text-text-dim">{note}</LiveNote>}
      {lone && <InUseCosts way={lone} startNote={props.startNote} fuel={props.fuel} />}
      <div className="@container">
        <div
          className={cx(
            'grid items-start gap-3',
            showWays && '@5xl:grid-cols-[minmax(0,1fr)_17rem]'
          )}
        >
          {showWays && (
            <div className="@5xl:order-last">
              <LegWaysPanel
                {...props}
                phone={isPhone ? { open, onToggle: () => setOpen((was) => !was) } : undefined}
              />
            </div>
          )}
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </div>
  );
}
