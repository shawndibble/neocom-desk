import { useMemo } from 'react';
import { parseStopRefs, serializeStopRefs, type StopRef } from '@/engine/route/stopRef';
import { capStops, repeatsStop } from '@/engine/route/tripPlan';
import { useCurrentSystem } from '@/features/route/currentSystem';
import { useJumpBasisInputs } from '@/features/route/jumpBasisInputs';
import { useRouteJump } from '@/features/route/routeJumpSettings';
import { shipBarredFromHighsec, useRouteShipMass } from '@/features/route/routeShip';
import { ROUTE_PARAMS } from '@/features/route/routeSafetyLink';
import { useJumpStart } from '@/features/route/useJumpStart';
import { useUrlParams } from '@/lib/useUrlState';
import type { StopOrderSettings } from './StopsPanel';
import { useRouteSafety } from './useRouteSafety';

function stopsFromLink(stops: readonly StopRef[], to: number | null): StopRef[] {
  const named = stops.length > 0 ? stops : to === null ? [] : [{ systemId: to, stationId: null }];
  return capStops(named).stops;
}

export function useTripParams() {
  const [params, setParams] = useUrlParams(ROUTE_PARAMS);
  const current = useCurrentSystem();
  const fromId = params.from ?? current.systemId;
  const refsKey = serializeStopRefs(stopsFromLink(params.stops, params.to)) ?? '';
  const stopRefs = useMemo(() => parseStopRefs(refsKey), [refsKey]);
  const stopsKey = stopRefs.map((stop) => stop.systemId).join(',');
  const stops = useMemo(() => (stopsKey === '' ? [] : stopsKey.split(',').map(Number)), [stopsKey]);
  return { params, setParams, current, fromId, stopRefs, stopsKey, stops };
}

export type TripParams = ReturnType<typeof useTripParams>;

export function useTripRoute({
  params,
  fromId,
  stops,
}: Pick<TripParams, 'params' | 'fromId' | 'stops'>) {
  const settings: StopOrderSettings = {
    optimize: params.opt,
    returnToStart: params.ret,
    keepLastStopLast: params.keep,
  };
  const repeats = repeatsStop(fromId, stops);
  const optimizing = settings.optimize && stops.length > 1 && !repeats;
  const routeShip = useRouteShipMass();
  const { routeQuery, holeQuery, holesState, holes, listed, bridgeQuery, gateRecords, bridges } =
    useJumpBasisInputs({
      preference: params.pref,
      holeOverrides: {
        enabled: params.wh,
        shipSize: params.whsize,
        minLifeHours: params.whlife,
        hubs: params.whhub,
      },
      bridgeOverride: params.jb,
      barredFromHighsec: shipBarredFromHighsec(routeShip.ship),
    });
  const jumpDrive = useRouteJump();
  const jumpStart = useJumpStart(jumpDrive.setup !== null);
  const state = useRouteSafety({
    fromId,
    stops,
    tripOptions: {
      optimize: optimizing,
      returnToStart: optimizing && settings.returnToStart,
      keepLastStopLast: optimizing && settings.keepLastStopLast,
    },
    route: {
      ...routeQuery,
      hydrated:
        routeQuery.hydrated &&
        bridgeQuery.hydrated &&
        gateRecords !== undefined &&
        jumpDrive.ready &&
        routeShip.ready,
    },
    holes,
    pins: params.pin,
    listed,
    bridges,
    jump: jumpDrive.setup,
    jumpStart: jumpStart.start,
  });
  return {
    settings,
    repeatsStop: repeats,
    routeQuery,
    holeQuery,
    holesState,
    bridgeQuery,
    gateRecords,
    bridges,
    jumpDrive,
    jumpStart,
    state,
  };
}
