import { createContext, useContext, useEffect } from 'react';
import type { StopRef } from '@/engine/route/stopRef';
import type { StarMapModel } from '@/engine/starMap/model';
import type { RouteSafetyLeg, RouteSafetyState, RouteSafetyTripRow } from '../useRouteSafety';
import type { TripParams } from '../useTripRoute';
import type { OverlayFrame } from './overlays/types';

export interface MapTrip {
  fromId: number | null;
  stops: readonly number[];
  stopRefs: readonly StopRef[];
  legs: readonly RouteSafetyLeg[] | null;
  rows: readonly RouteSafetyTripRow[] | null;
  stopIndexes: readonly number[] | null;
  jumps: number | null;
  setStops: (next: StopRef[]) => void;
  setStart: (systemId: number) => void;
  setJumpPlan: (fromId: number, landingIds: readonly number[]) => void;
}

export function mapTrip(
  {
    setParams,
    fromId,
    stops,
    stopRefs,
  }: Pick<TripParams, 'setParams' | 'fromId' | 'stops' | 'stopRefs'>,
  state: RouteSafetyState
): MapTrip {
  const route = state.kind === 'route' ? state : null;
  return {
    fromId,
    stops,
    stopRefs,
    legs: route?.legs ?? null,
    rows: route?.trip?.rows ?? null,
    stopIndexes: route?.trip?.stopIndexes ?? null,
    jumps: route?.trip?.summary.jumps ?? null,
    setStops: (next) =>
      setParams(
        { stops: next, to: null, ...(stops.length > 0 ? { pin: [] } : {}) },
        { push: true }
      ),
    setJumpPlan: (from, landingIds) =>
      setParams(
        {
          from,
          stops: landingIds.map((systemId) => ({ systemId, stationId: null })),
          to: null,
          pin: landingIds.map(() => 'jump'),
        },
        { push: true }
      ),
    setStart: (systemId) =>
      setParams(
        {
          from: systemId,
          pin: [],
          ...(stops.includes(systemId)
            ? { stops: stopRefs.filter((s) => s.systemId !== systemId), to: null }
            : {}),
        },
        { push: true }
      ),
  };
}

export const NO_TRIP: MapTrip = {
  fromId: null,
  stops: [],
  stopRefs: [],
  legs: null,
  rows: null,
  stopIndexes: null,
  jumps: null,
  setStops: () => {},
  setStart: () => {},
  setJumpPlan: () => {},
};

export interface BottomCover {
  el: HTMLElement;
  settled: boolean;
}

export interface StarMapApi {
  model: StarMapModel;
  selectedId: number | null;
  trip: MapTrip | null;
  overlays: readonly OverlayFrame[];
  select: (systemId: number | null) => void;
  flyTo: (systemId: number) => void;
  register: (frame: OverlayFrame) => () => void;
  setBottomCover: (cover: BottomCover | null) => void;
}

export const StarMapContext = createContext<StarMapApi | null>(null);

export function useStarMap(): StarMapApi {
  const api = useContext(StarMapContext);
  if (!api) throw new Error('useStarMap needs a StarMap above it');
  return api;
}

export function useMapOverlay(frame: OverlayFrame | null): void {
  const { register } = useStarMap();
  useEffect(() => (frame ? register(frame) : undefined), [frame, register]);
}

export const MAP_VIEWS = ['2d', '3d'] as const;
export type MapViewMode = (typeof MAP_VIEWS)[number];
