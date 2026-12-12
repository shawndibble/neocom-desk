import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataAgeBadge,
  EmptyState,
  LiveNote,
  PageHeader,
  Panel,
  Spinner,
  TabPanel,
} from '@/components/ui';
import type { RouteSafetyRow } from '@/engine/route/routeSafety';
import { MAX_STOPS } from '@/engine/route/tripPlan';
import { useAvoidedSystems } from '@/features/route/avoidedSystems';
import { saveRouteHoleDefault, type RouteHoleChange } from '@/features/route/routeHoleSettings';
import { useAvoidedSystemsEnabled, useDefaultRoutePreference } from '@/features/route/routeRules';
import { useRouteBridgesEnabled } from '@/features/route/routeBridgeSettings';
import { useRouteJumpRange, useRouteJumpsEnabled } from '@/features/route/routeJumpSettings';
import { useArriveBy } from '@/features/route/useArriveBy';
import { hopsOf } from '@/engine/route/routeSafetyTrip';
import { useRouteJumpDocks } from '@/features/route/routeDocks';
import { routeMassCheck } from '@/engine/route/jumpMass';
import { shipBarredFromHighsec, useRouteShipMass } from '@/features/route/routeShip';
import { useSolarSystemIndex, useSystemName } from '@/features/route/useSolarSystems';
import { useFocusAfterCommit } from '@/lib/useFocusAfterCommit';
import { useRetryFocus } from '@/lib/useRetryFocus';
import { AnsiblexGatesDialog, type AnsiblexDialogMode } from './AnsiblexGatesDialog';
import { AvoidSystemDialog, type AvoidTarget } from './AvoidSystemDialog';
import { LegBody, TripJumpTotals, type ArriveByInput, type LegWaysProps } from './LegWays';
import { LinkedKillsLines } from './LinkedKills';
import { IncursionsPanel, type RouteAction } from './IncursionsPanel';
import { PreferenceCards } from './PreferenceCards';
import { QuickPicks } from './QuickPicks';
import { RouteRulesPanel } from './RouteRulesPanel';
import { RouteShipField } from './RouteShipField';
import { RouteSkeleton } from './RouteSkeleton';
import { TheraModal } from './TheraModal';
import { RouteStrip } from './RouteStrip';
import { TripTimeLine } from './TripTimeLine';
import { RouteSystemsTable, type HoleRowProps, type KillWindow } from './RouteSystemsTable';
import { KILLS_DAY_SECONDS } from '@/lib/zkillboard';
import { pinFirstLeg } from '@/features/route/routeSafetyLink';
import { routeSystemName } from './routeSystemName';
import { SetWaypoints } from './SetWaypoints';
import { StopsPanel } from './StopsPanel';
import { useStationLabels } from './useStationLabels';
import { TripLegs } from './TripLegs';
import type { RouteHolesState } from '@/features/route/useRouteHoles';
import { sameSavedRoute, useSavedRoute } from './savedRoute';
import { useRouteKills, type RouteKillsCell } from './useRouteKills';
import { usePreferenceRoutes } from './usePreferenceRoutes';
import type { RouteSafetyLeg, RouteSafetyState } from './useRouteSafety';
import { useTripParams, useTripRoute } from './useTripRoute';
import type { TravelTabProps } from './travelTab';

const HOLE_PARAM = {
  enabled: 'wh',
  shipSize: 'whsize',
  minLifeHours: 'whlife',
  hubs: 'whhub',
} as const;

export function RouteSafetyTab({ tabBar, tabsId }: TravelTabProps) {
  const { t } = useTranslation();
  const tripParams = useTripParams();
  const { params, setParams, current, fromId, stopRefs, stopsKey, stops } = tripParams;
  const fromIsGame = params.from === null && current.source === 'game';
  const fromIsPicked = params.from === null && current.source === 'picked';
  const fromName = useSystemName(fromId);
  const systems = useSolarSystemIndex();
  const stationIds = useMemo(
    () => stopRefs.flatMap((stop) => (stop.stationId === null ? [] : [stop.stationId])),
    [stopRefs]
  );
  const { labels: stationLabels, remember: rememberStation } = useStationLabels(stationIds);
  const {
    settings,
    routeQuery,
    holeQuery,
    holesState,
    bridgeQuery,
    gateRecords,
    bridges,
    jumpDrive,
    jumpStart,
    state,
    repeatsStop,
  } = useTripRoute(tripParams);
  const [bridgeDialog, setBridgeDialog] = useState<AnsiblexDialogMode | null>(null);
  const [theraOpen, setTheraOpen] = useState(false);
  const jumpEnabled = useRouteJumpsEnabled((s) => s.value);
  const jumpRange = useRouteJumpRange((s) => s.value);
  const jumpDocks = useRouteJumpDocks((s) => s.value);
  const arrive = useArriveBy();
  const preferenceCardList = usePreferenceRoutes(state, routeQuery.rules.preference);
  const routeShip = useRouteShipMass().ship;
  const onHoleChange = (change: RouteHoleChange) => {
    saveRouteHoleDefault(change);
    setParams({ [HOLE_PARAM[change.field]]: null });
  };
  const takenSystems = useMemo(
    () => new Set(fromId === null ? stops : [fromId, ...stops]),
    [fromId, stops]
  );
  const pinLeg = (index: number, pin: string | null) => {
    const next = [...params.pin];
    while (next.length <= index) next.push('');
    next[index] = pin ?? '';
    setParams({ pin: next }, { push: true });
  };
  const routeSystems = useMemo(() => {
    if (state.kind !== 'route') return null;
    const seen = new Map<number, RouteSafetyRow>();
    for (const leg of state.legs) {
      for (const row of leg.rows ?? []) if (!seen.has(row.systemId)) seen.set(row.systemId, row);
    }
    return [...seen.values()].map((row) => ({ systemId: row.systemId, band: row.band }));
  }, [state]);
  const killsOf = useRouteKills(routeSystems);
  const [dayKills, setDayKills] = useState(false);
  const dayKillsOf = useRouteKills(dayKills ? routeSystems : null, KILLS_DAY_SECONDS);
  const killWindow: KillWindow = {
    day: dayKills,
    onToggle: () => setDayKills((day) => !day),
    killsOf: dayKills ? dayKillsOf : killsOf,
  };
  useEffect(() => {
    if (routeSystems === null || fromId === null || stops.length === 0) return;
    const next = { fromId, stops, systems: routeSystems.map((system) => system.systemId) };
    void (async () => {
      await useSavedRoute.getState().hydrate();
      if (!sameSavedRoute(useSavedRoute.getState().value, next)) {
        await useSavedRoute.getState().setValue(next);
      }
    })();
  }, [routeSystems, fromId, stops]);
  const avoided = useAvoidedSystems((s) => s.value);
  const avoidedEnabled = useAvoidedSystemsEnabled((s) => s.value);
  const [avoidTarget, setAvoidTarget] = useState<AvoidTarget | null>(null);
  const avoidAction = (_leg: RouteSafetyLeg, row: RouteSafetyRow) =>
    row.systemId === fromId ||
    stops.includes(row.systemId) ||
    (avoidedEnabled && avoided.includes(row.systemId))
      ? null
      : () => setAvoidTarget({ systemId: row.systemId, name: routeSystemName(row) });

  const focusAfterCommit = useFocusAfterCommit();
  const focusStopsOnChange = useRef(false);
  const incursionRouteAction = (systemId: number): RouteAction =>
    systemId === fromId || stops.includes(systemId)
      ? 'on-route'
      : stops.length >= MAX_STOPS
        ? 'full'
        : 'add';
  const routeToIncursion = (systemId: number) => {
    if (incursionRouteAction(systemId) !== 'add') return;
    setParams(
      {
        stops: [...stopRefs, { systemId, stationId: null }],
        to: null,
        ...(stops.length > 0 ? { pin: [] } : {}),
      },
      { push: true }
    );
    focusStopsOnChange.current = true;
  };
  useEffect(() => {
    if (!focusStopsOnChange.current) return;
    focusStopsOnChange.current = false;
    focusAfterCommit(
      () => document.querySelector<HTMLElement>('[data-stops-list]'),
      () => document.querySelector<HTMLElement>('[data-stops-panel]')
    );
  }, [stopsKey, focusAfterCommit]);

  const fromTrigger =
    fromId === null
      ? t('travel.pickSystem')
      : fromIsGame
        ? t('travel.currentSystem', { system: fromName ?? '…' })
        : fromIsPicked
          ? t('travel.pickedSystem', { system: fromName ?? '…' })
          : (fromName ?? '…');
  const stationOf = new Map(stopRefs.map((stop) => [stop.systemId, stop.stationId]));
  const nameOf = (systemId: number, stationId = stationOf.get(systemId)) => {
    const station = stationId == null ? undefined : stationLabels.get(stationId);
    return station ?? systems?.get(systemId)?.name ?? t('travel.stops.unnamed', { id: systemId });
  };
  const orderNote =
    state.kind === 'route' && state.reordered
      ? t('travel.stops.orderChanged', {
          order: state.reordered.stops
            .map((id) => nameOf(id))
            .join(t('travel.stops.orderSeparator')),
          typed: t('travel.summary.jumps', { count: state.reordered.typedJumps }),
          jumps: t('travel.summary.jumps', { count: state.reordered.jumps }),
        })
      : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('travel.title')}
        meta={
          state.kind === 'route' && state.fetchedAt !== null ? (
            <DataAgeBadge date={state.fetchedAt} note={t('travel.dataAgeNote')} />
          ) : undefined
        }
      />
      {tabBar}
      <TabPanel tabsId={tabsId} tabId="route" className="space-y-4">
        <div className="focus:outline-none" data-stops-panel>
          <StopsPanel
            fromId={fromId}
            fromName={fromId === null ? fromTrigger : nameOf(fromId)}
            fromTrigger={fromTrigger}
            onFromChange={(systemId) => setParams({ from: systemId, pin: [] }, { push: true })}
            onFromReset={
              params.from !== null || current.source === 'picked'
                ? () => {
                    current.clearPick();
                    setParams({ from: null, pin: [] }, { push: true });
                  }
                : undefined
            }
            stops={stopRefs}
            onStopsChange={(next, picked) => {
              if (picked) rememberStation(picked.id, picked.name);
              setParams(
                { stops: next, to: null, ...(stops.length > 0 ? { pin: [] } : {}) },
                { push: true }
              );
              if (stops.length === 0 && next.length > 0) focusStopsOnChange.current = true;
            }}
            settings={settings}
            onSettingsChange={(patch) =>
              setParams({
                pin: [],
                ...(patch.optimize === undefined ? {} : { opt: patch.optimize }),
                ...(patch.returnToStart === undefined ? {} : { ret: patch.returnToStart }),
                ...(patch.keepLastStopLast === undefined ? {} : { keep: patch.keepLastStopLast }),
              })
            }
            optimizeBlocked={
              state.kind === 'route' && state.unreachable
                ? t('travel.stops.optimizeBlocked')
                : repeatsStop
                  ? t('travel.stops.optimizeBlockedRepeat')
                  : null
            }
            orderNote={orderNote}
            nameOf={nameOf}
            shipName={routeShip?.name ?? null}
            shipField={
              <RouteShipField
                hint={t('travel.holes.shipHint')}
                onHullSize={(value) => onHoleChange({ field: 'shipSize', value })}
              />
            }
            quickPicks={
              <QuickPicks
                current={current}
                taken={takenSystems}
                onPick={(systemId) => {
                  setParams({ stops: [{ systemId, stationId: null }], to: null }, { push: true });
                  focusStopsOnChange.current = true;
                }}
              />
            }
          />
        </div>
        <PreferenceCards
          cards={preferenceCardList}
          onSelect={(pref) => {
            void useDefaultRoutePreference.getState().setValue(pref);
            setParams({ pref: null });
          }}
        />
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            <RouteBody
              state={state}
              multiStop={stops.length > 1}
              nameOf={nameOf}
              killsOf={killsOf}
              killWindow={killWindow}
              avoidAction={avoidAction}
              holesState={holesState}
              pinned={params.pin.some((token) => token !== '')}
              onUse={pinLeg}
              bridges={bridges === null ? 'off' : bridges.length === 0 ? 'none' : 'known'}
              onSetUpBridges={setBridgeDialog}
              jumpUnavailable={jumpDrive.unavailable}
              startNote={jumpStart.note}
              fuelTypeId={jumpDrive.setup?.drive.fuelTypeId ?? null}
              arriveBy={
                jumpDrive.setup && arrive.arriveAt !== null
                  ? {
                      drive: jumpDrive.setup.drive,
                      start: jumpStart.start,
                      arriveAt: arrive.arriveAt,
                      now: arrive.now,
                    }
                  : null
              }
            />
          </div>
          <div className="min-w-0 space-y-4">
            <RouteRulesPanel
              preference={routeQuery.rules.preference}
              holeQuery={holeQuery}
              onBrowseWormholes={() => setTheraOpen(true)}
              onHoleChange={onHoleChange}
              bridges={{
                bridgeQuery,
                onBridgesChange: (enabled) => {
                  void useRouteBridgesEnabled.getState().setValue(enabled);
                  setParams({ jb: null });
                },
                bridgeCount: gateRecords?.length ?? 0,
                onManageBridges: () => setBridgeDialog('search'),
              }}
              jump={{
                enabled: jumpEnabled,
                onEnabledChange: (enabled) =>
                  void useRouteJumpsEnabled.getState().setValue(enabled),
                range: jumpRange,
                onRangeChange: (range) => void useRouteJumpRange.getState().setValue(range),
                docks: jumpDocks,
                onDocksChange: (docks) => void useRouteJumpDocks.getState().setValue(docks),
                arriveBy: arrive.time,
                onArriveByChange: arrive.setTime,
                skills: jumpDrive.skills,
                unavailable: jumpDrive.unavailable,
              }}
            />
            <IncursionsPanel
              current={current}
              routeAction={incursionRouteAction}
              onRoute={routeToIncursion}
            />
          </div>
        </div>
        <AvoidSystemDialog
          target={avoidTarget}
          route={state.kind === 'route' ? state : null}
          onClose={() => setAvoidTarget(null)}
        />
        <TheraModal
          open={theraOpen}
          onClose={() => setTheraOpen(false)}
          originId={fromId}
          routeQuery={routeQuery}
          onUse={(holeId) => {
            setParams({ wh: true, pin: pinFirstLeg(params.pin, holeId) }, { push: true });
            setTheraOpen(false);
          }}
        />
        {bridgeDialog !== null && (
          <AnsiblexGatesDialog
            mode={bridgeDialog}
            systems={systems}
            onClose={() => setBridgeDialog(null)}
          />
        )}
      </TabPanel>
    </div>
  );
}

function RouteBody({
  state,
  multiStop,
  nameOf,
  killsOf,
  killWindow,
  avoidAction,
  holesState,
  pinned,
  onUse,
  bridges,
  onSetUpBridges,
  jumpUnavailable,
  startNote,
  fuelTypeId,
  arriveBy,
}: {
  state: RouteSafetyState;
  arriveBy: Omit<ArriveByInput, 'hops'> | null;
  fuelTypeId: number | null;
  jumpUnavailable: boolean;
  multiStop: boolean;
  nameOf: (systemId: number) => string;
  killsOf: (systemId: number) => RouteKillsCell;
  killWindow: KillWindow;
  avoidAction: (leg: RouteSafetyLeg, row: RouteSafetyRow) => (() => void) | null;
  holesState: RouteHolesState;
  pinned: boolean;
  onUse: (index: number, pin: string | null) => void;
} & Pick<LegWaysProps, 'bridges' | 'onSetUpBridges' | 'startNote'>) {
  const { t } = useTranslation();
  const mass = useRouteShipMass();
  const [routeRef, armRetryFocus] = useRetryFocus(
    mass.retrying ? 'busy' : mass.failed ? 'failed' : 'ok',
    'shipMass'
  );
  switch (state.kind) {
    case 'incomplete':
      return (
        <RouteSkeleton hint={pinned ? t('travel.ways.pickDestination') : t('travel.pickHint')} />
      );
    case 'same-system':
      return <EmptyState title={t('travel.sameSystemTitle')} hint={t('travel.sameSystemHint')} />;
    case 'no-route':
      return (
        <EmptyState
          title={t('travel.noRouteTitle')}
          hint={
            mass.ship && shipBarredFromHighsec(mass.ship)
              ? t('travel.noRouteHighsecHint', { ship: mass.ship.name })
              : t('travel.noRouteHint')
          }
        />
      );
    case 'unknown':
      return <EmptyState title={t('travel.unknownTitle')} hint={t('travel.unknownHint')} />;
    case 'loading':
      return (
        <div className="flex justify-center py-10">
          <Spinner label={t('common.loading')} />
        </div>
      );
    case 'route': {
      const { trip } = state;
      const check = trip
        ? routeMassCheck(trip.rows, mass.ship?.massKg ?? null, mass.holeTable)
        : null;
      const massBlocked = check ? check.blocked + check.bridgeBlocked : 0;
      const onlyLeg = state.legs[0];
      const startId = onlyLeg?.from;
      const fuel =
        startId !== undefined && fuelTypeId !== null && mass.ship
          ? {
              typeId: fuelTypeId,
              shipTypeId: mass.ship.typeId,
              systemId: startId,
              systemName: nameOf(startId),
            }
          : undefined;
      const jumpLegs = state.legs.filter((leg) => leg.ways.some((way) => way.inUse && way.jump));
      const fuelOnLegOne = jumpLegs.length === 1 && jumpLegs[0] === onlyLeg;
      const holeRows: HoleRowProps = {
        holesFetchedAt: holesState.kind === 'ready' ? holesState.fetchedAt : null,
        now: holesState.kind === 'ready' ? holesState.now : 0,
      };
      const ways = {
        now: holesState.kind === 'ready' ? holesState.now : 0,
        holes: holesState.kind,
        bridges,
        onSetUpBridges,
        startNote,
        fuel: fuelOnLegOne ? fuel : undefined,
      };
      return (
        <Panel>
          <div ref={routeRef} tabIndex={-1} className="space-y-3 focus:outline-none">
            {jumpUnavailable && (
              <p className="text-xs text-warning">{t('travel.jumpDrive.unavailable')}</p>
            )}
            {trip && (
              <SetWaypoints legs={state.legs} nameOf={nameOf}>
                <div className="min-w-0 space-y-1">
                  <TripTimeLine trip={trip} />
                  {trip.jump && (state.legs.length > 1 || arriveBy) && (
                    <TripJumpTotals
                      jump={trip.jump}
                      fuel={fuel}
                      hideFuel={fuelOnLegOne}
                      arriveOnly={state.legs.length === 1}
                      arrive={arriveBy ? { ...arriveBy, hops: hopsOf(trip.rows) } : undefined}
                    />
                  )}
                </div>
              </SetWaypoints>
            )}
            {trip && (
              <RouteStrip
                rows={trip.rows}
                killsOf={killsOf}
                stopIndexes={multiStop ? trip.stopIndexes : undefined}
              />
            )}
            {trip && <LinkedKillsLines routeIds={trip.rows.map((row) => row.systemId)} />}
            {mass.ship && massBlocked > 0 && (
              <p className="text-xs text-warning">
                {t('travel.summary.massLine', { count: massBlocked, ship: mass.ship.name })}
              </p>
            )}
            {mass.failed && (
              <div className="flex flex-wrap items-center gap-2">
                <LiveNote className="text-sm text-text-dim">
                  {t('travel.shipMassUnavailable')}
                </LiveNote>
                <Button
                  size="sm"
                  loading={mass.retrying}
                  onClick={() => {
                    armRetryFocus();
                    mass.retry();
                  }}
                >
                  {t('common.retry')}
                </Button>
              </div>
            )}
            {holesState.kind === 'loading' && (
              <Spinner size="sm" showLabel label={t('travel.holes.loading')} className="text-sm" />
            )}
            {holesState.kind === 'unavailable' && (
              <LiveNote className="text-sm text-text-dim">{t('travel.holes.unavailable')}</LiveNote>
            )}
            {state.activityLoading && (
              <Spinner
                size="sm"
                showLabel
                label={t('travel.activityLoading')}
                className="text-sm"
              />
            )}
            {state.activityUnavailable && (
              <LiveNote className="text-sm text-text-dim">
                {t('travel.activityUnavailable')}
              </LiveNote>
            )}
            {!multiStop && onlyLeg?.rows ? (
              <LegBody
                leg={onlyLeg}
                number={1}
                multiStop={false}
                nameOf={nameOf}
                onUse={(pin) => onUse(0, pin)}
                {...ways}
              >
                <RouteSystemsTable
                  rows={onlyLeg.rows}
                  waits={onlyLeg.ways.find((way) => way.inUse)?.jump?.waits}
                  killWindow={killWindow}
                  avoidAction={(row) => avoidAction(onlyLeg, row)}
                  label={t('travel.tableLabel')}
                  {...holeRows}
                />
              </LegBody>
            ) : (
              <TripLegs
                key={state.legs.map((leg) => `${leg.from}-${leg.to}`).join(',')}
                legs={state.legs}
                nameOf={nameOf}
                killWindow={killWindow}
                avoidAction={avoidAction}
                holes={holeRows}
                ways={ways}
                onUse={onUse}
              />
            )}
          </div>
        </Panel>
      );
    }
  }
}
