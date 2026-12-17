import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { StarMapContext, type MapTrip, type StarMapApi } from '../starMapContext';
import MarkedAreaOverlay from './markedAreaOverlay';
import type { MapView, OverlayFrame } from './types';

const systems: MapSystem[] = [
  [1, 'Centre'],
  [2, 'Busy'],
  [3, 'Quiet'],
  [4, 'Edge'],
  [5, 'Beyond'],
].map(([id, name]) => ({
  id: id as number,
  name: name as string,
  security: 0.9,
  x: 0,
  y: 0,
  regionId: 10,
  constellationId: 1,
}));

const model = {
  systems,
  byId: new Map(systems.map((s) => [s.id, s])),
  neighbours: new Map<number, number[]>([
    [1, [2, 3]],
    [2, [1, 4]],
    [3, [1]],
    [4, [2, 5]],
    [5, [4]],
  ]),
} as unknown as StarMapModel;

vi.mock('../useStarMapModel', () => ({
  useStarMapModel: () => ({ status: 'ready', data: model }),
}));

function mount(search: string) {
  const frames: (OverlayFrame | null)[] = [];
  const api = {
    model,
    selectedId: null,
    trip: {} as MapTrip,
    overlays: [],
    select: () => {},
    flyTo: () => {},
    register: (frame: OverlayFrame) => {
      frames.push(frame);
      return () => frames.push(null);
    },
    setBottomCover: () => {},
  } as unknown as StarMapApi;
  render(
    <MemoryRouter initialEntries={[`/travel/map${search}`]}>
      <StarMapContext.Provider value={api}>
        <MarkedAreaOverlay />
      </StarMapContext.Provider>
    </MemoryRouter>
  );
  return frames;
}

describe('MarkedAreaOverlay', () => {
  it('marks nothing without an area', () => {
    expect(mount('').filter(Boolean)).toEqual([]);
  });

  it('rings the systems within the radius and moves their counts into the circles', () => {
    const frame = mount('?area=1').filter(Boolean).at(-1)!;
    expect([...frame.focusIds!].sort()).toEqual([1, 2, 3, 4]);
    expect([...frame.figureInDotIds!].sort()).toEqual([1, 2, 3, 4]);
    expect(frame.legend).toEqual([
      expect.objectContaining({ label: 'Marked area: 2 jumps around Centre', ring: true }),
    ]);

    const texts: string[] = [];
    const ctx = {
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      measureText: (text: string) => ({ width: text.length * 6 }),
      fillText: (text: string) => texts.push(text),
    } as unknown as CanvasRenderingContext2D;
    frame.draw!({
      ctx,
      size: { width: 100, height: 100 },
      camera: { x: 0, y: 0, z: 1 },
      model,
      selectedId: null,
      toScreen: () => ({ x: 50, y: 50 }),
      badgeOf: (id) => (id === 2 ? { text: '37' } : null),
      dotOf: () => null,
    } as MapView);
    expect(texts).toEqual(['37']);
  });
});
