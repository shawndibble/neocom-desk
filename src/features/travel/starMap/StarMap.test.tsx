import { render, waitFor } from '@testing-library/react';
import { StrictMode, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { StarMapModel } from '@/engine/starMap/model';
import securityLayer from './layers/securityLayer';
import { StarMap } from './StarMap';
import { useMapOverlay } from './starMapContext';
import { renderFrame, type FrameState } from './starMapRender';

const overlays = vi.hoisted(() => ({ list: [] as (() => null)[] }));

vi.mock('./mapBake', () => ({ prepareLayer: () => ({}) }));
vi.mock('./starMapRender', () => ({
  mapView: () => ({}),
  renderFrame: vi.fn(() => 'pan'),
}));
vi.mock('@/lib/useMediaQuery', async (original) => ({
  ...(await original<typeof import('@/lib/useMediaQuery')>()),
  usePrefersReducedMotion: () => true,
}));
vi.mock('./overlays/registry', () => ({
  get MAP_OVERLAYS() {
    return overlays.list;
  },
}));

const sys = (id: number, x: number, y: number) => ({
  id,
  name: `S${id}`,
  x,
  y,
  security: 0.5,
  regionId: 1,
  constellationId: 1,
});
const systems = [sys(1, 50, 50), sys(2, 900, 900), sys(3, 1000, 100)];
const model = {
  size: 1000,
  systems,
  byId: new Map(systems.map((s) => [s.id, s])),
} as unknown as StarMapModel;

const TRIP_FRAME = { id: 'trip', order: 0, fitIds: [2, 3] };

function TripFit() {
  const [planned, setPlanned] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setPlanned(true), 50);
    return () => clearTimeout(id);
  }, []);
  useMapOverlay(planned ? TRIP_FRAME : null);
  return null;
}

const lastCamera = () => (vi.mocked(renderFrame).mock.lastCall![1] as FrameState).camera;

const mapOf = (selectedId: number | null, homeId: number | null = null) => (
  <StrictMode>
    <StarMap
      model={model}
      layer={securityLayer}
      data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
      selectedId={selectedId}
      homeId={homeId}
      onSelect={() => {}}
    />
  </StrictMode>
);

const renderMap = (selectedId: number | null) => render(mapOf(selectedId));

describe('StarMap', () => {
  beforeEach(() => {
    overlays.list = [];
    vi.mocked(renderFrame).mockClear();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  afterEach(() => vi.restoreAllMocks());

  it('draws under StrictMode, whose effect replay cancels the first frame', async () => {
    const { container } = renderMap(null);
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    expect(container.querySelector('[role="application"]')).toHaveAttribute('data-zoom');
  });

  it('keeps the selected system centred when the trip fit arrives after it', async () => {
    overlays.list = [TripFit];
    renderMap(1);
    await waitFor(() =>
      expect((vi.mocked(renderFrame).mock.lastCall![1] as FrameState).overlays).toHaveLength(1)
    );
    const cam = lastCamera();
    expect(50 * cam.z + cam.x).toBeCloseTo(200);
    expect(50 * cam.z + cam.y).toBeCloseTo(150);
  });

  it('stays put when the selection closes or the Current System changes while one is selected', async () => {
    const { rerender } = render(mapOf(1));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    const before = lastCamera();
    vi.mocked(renderFrame).mockClear();
    rerender(mapOf(1, 2));
    rerender(mapOf(null, 2));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    expect(lastCamera()).toEqual(before);
  });

  it('centres on the Current System when it loads after the first draw', async () => {
    const { rerender } = render(mapOf(null));
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    rerender(mapOf(null, 2));
    await waitFor(() => {
      const cam = lastCamera();
      expect(900 * cam.z + cam.x).toBeCloseTo(200);
      expect(900 * cam.z + cam.y).toBeCloseTo(150);
    });
  });
});
