// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { StarMapModel } from '@/engine/starMap/model';
import { drawStatic } from './mapStatic';
import type { PreparedLayer } from './mapBake';
import { renderFrame, type DepthFrame, type FrameState, type StaticCache } from './starMapRender';

vi.mock('./mapStatic', () => ({ drawStatic: vi.fn() }));
vi.mock('./mapLabels', () => ({ drawLabels: vi.fn(() => []) }));

const fakeCtx = () =>
  new Proxy({} as CanvasRenderingContext2D, {
    get: (target, key) => (key in target ? target[key as keyof typeof target] : () => undefined),
    set: (target, key, value) => Reflect.set(target, key, value),
  });

const screen = fakeCtx();
const cacheCtx = fakeCtx();

const model = {
  systems: [],
  indexOf: new Map(),
  neighbours: new Map(),
  byId: new Map(),
} as unknown as StarMapModel;
const depth = (): DepthFrame => ({
  band: new Uint8Array(0),
  alpha: [1],
  size: [1],
  sideOn: false,
  slide: 1,
});
const frame = (d: DepthFrame): FrameState => ({
  model,
  layer: {} as PreparedLayer,
  size: { width: 100, height: 100 },
  dpr: 1,
  camera: { x: 0, y: 0, z: 1 },
  selectedId: null,
  hoverId: null,
  overlays: [],
  depth: d,
  controls: null,
});
const lastDraw = () => vi.mocked(drawStatic).mock.lastCall!;

describe('renderFrame', () => {
  it('draws straight to the screen while the 3D pose moves, then caches once it stops', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => cacheCtx as unknown as RenderingContext
    );
    const slot: { current: StaticCache | null } = { current: null };
    renderFrame(screen, frame(depth()), slot, false);
    expect(lastDraw()[0]).toBe(cacheCtx);
    const cached = slot.current!.canvas;

    const moved = depth();
    expect(renderFrame(screen, frame(moved), slot, true).plan).toBe('moving');
    expect(lastDraw()[0]).toBe(screen);
    expect(lastDraw()[5]).toBe(true);
    expect(slot.current!.canvas).toBe(cached);

    renderFrame(screen, frame(moved), slot, false);
    expect(lastDraw()[0]).toBe(cacheCtx);
    expect(lastDraw()[5]).toBeUndefined();
  });

  it('rebuilds the cache when the 3D pose jumps with nothing moving', () => {
    vi.mocked(drawStatic).mockClear();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => cacheCtx as unknown as RenderingContext
    );
    const slot: { current: StaticCache | null } = { current: null };
    renderFrame(screen, frame(depth()), slot, false);
    expect(renderFrame(screen, frame(depth()), slot, false).plan).toBe('rebuild');
    expect(drawStatic).toHaveBeenCalledTimes(2);
    expect(lastDraw()[0]).toBe(cacheCtx);
    expect(lastDraw()[5]).toBeUndefined();
  });
});
