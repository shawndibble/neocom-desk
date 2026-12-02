import { createContext, useContext, useEffect } from 'react';
import type { StarMapModel } from '@/engine/starMap/model';
import type { RouteSafetyState } from '../useRouteSafety';
import type { TripParams } from '../useTripRoute';
import type { OverlayFrame } from './overlays/types';

export interface MapTrip extends Omit<TripParams, 'current'> {
  state: RouteSafetyState;
}

export interface StarMapApi {
  model: StarMapModel;
  selectedId: number | null;
  trip: MapTrip | null;
  overlays: readonly OverlayFrame[];
  select: (systemId: number | null) => void;
  flyTo: (systemId: number) => void;
  register: (frame: OverlayFrame) => () => void;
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
