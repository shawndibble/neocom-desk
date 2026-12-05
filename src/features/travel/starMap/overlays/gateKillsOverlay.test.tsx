import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { StarMapModel } from '@/engine/starMap/model';
import { StarMapContext, type MapTrip, type StarMapApi } from '../starMapContext';
import type { OverlayFrame } from './types';

const TRIP_SYSTEM = 30002062;
const PICKED = 30000142;

vi.mock('../gateKills/useGateKills', () => ({
  useGateKills: (ids: readonly number[]) =>
    ids.length === 0 || ids.includes(PICKED)
      ? undefined
      : new Map([
          [TRIP_SYSTEM, [{ destinationId: 1, destinationName: 'A', kills: 1, newestAgeMs: 0 }]],
        ]),
}));

const { default: GateKillsOverlay } = await import('./gateKillsOverlay');

const model = {
  byId: new Map([
    [TRIP_SYSTEM, { id: TRIP_SYSTEM }],
    [PICKED, { id: PICKED }],
  ]),
} as unknown as StarMapModel;
const trip = { rows: [{ systemId: TRIP_SYSTEM }] } as unknown as MapTrip;

function api(selectedId: number | null, frames: (OverlayFrame | null)[]): StarMapApi {
  return {
    model,
    selectedId,
    trip,
    overlays: [],
    select: () => {},
    flyTo: () => {},
    register: (frame) => {
      frames.push(frame);
      return () => frames.push(null);
    },
    height: 0,
    setBottomCover: () => {},
  };
}

describe('GateKillsOverlay', () => {
  it("keeps the trip's marks while a clicked system's gate kills load", () => {
    const frames: (OverlayFrame | null)[] = [];
    const { rerender } = render(
      <StarMapContext.Provider value={api(null, frames)}>
        <GateKillsOverlay />
      </StarMapContext.Provider>
    );
    expect(frames.at(-1)?.labelIds).toEqual([TRIP_SYSTEM]);

    rerender(
      <StarMapContext.Provider value={api(PICKED, frames)}>
        <GateKillsOverlay />
      </StarMapContext.Provider>
    );
    expect(frames.at(-1)?.labelIds).toEqual([TRIP_SYSTEM]);
  });
});
