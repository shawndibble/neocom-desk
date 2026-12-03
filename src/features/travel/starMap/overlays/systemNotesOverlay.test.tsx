import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { StarMapModel } from '@/engine/starMap/model';
import { useSystemNotes } from '@/features/travel/systemNotes';
import { StarMapContext, type MapTrip, type StarMapApi } from '../starMapContext';
import { TEXT_DIM } from '../canvasKit';
import SystemNotesOverlay from './systemNotesOverlay';
import type { MapView, OverlayFrame } from './types';

const TAMA = 30002813;
const JITA = 30000142;

function api(frames: (OverlayFrame | null)[]): StarMapApi {
  return {
    model: {} as StarMapModel,
    selectedId: null,
    trip: {} as MapTrip,
    overlays: [],
    select: () => {},
    flyTo: () => {},
    register: (frame) => {
      frames.push(frame);
      return () => frames.push(null);
    },
  };
}

function mount() {
  const frames: (OverlayFrame | null)[] = [];
  render(
    <StarMapContext.Provider value={api(frames)}>
      <SystemNotesOverlay />
    </StarMapContext.Provider>
  );
  return frames;
}

describe('SystemNotesOverlay', () => {
  beforeEach(() => {
    useSystemNotes.setState({ value: {}, hydrated: true });
  });

  it('draws nothing for a pilot with no notes', () => {
    expect(mount().filter(Boolean)).toEqual([]);
  });

  it('marks only noted systems and adds the clipped first line on hover, nothing else', () => {
    useSystemNotes.setState({
      value: { [TAMA]: { text: `\n gate camp at the ${'x'.repeat(60)}\nsecond`, updatedAt: 1 } },
      hydrated: true,
    });
    const frame = mount().at(-1)!;

    expect(Object.keys(frame).sort()).toEqual(['draw', 'hoverNotes', 'id', 'order']);
    const line = frame.hoverNotes!.get(TAMA)!;
    expect(line.startsWith('gate camp at the x')).toBe(true);
    expect(line).toHaveLength(40);
    expect(line.endsWith('…')).toBe(true);

    const rects: number[][] = [];
    const ctx = {
      fillStyle: '',
      fillRect: (...args: number[]) => rects.push(args),
    } as unknown as CanvasRenderingContext2D;
    frame.draw!({
      ctx,
      size: { width: 100, height: 100 },
      camera: { x: 0, y: 0, z: 0.25 },
      model: {} as StarMapModel,
      selectedId: null,
      toScreen: (id) => (id === TAMA || id === JITA ? { x: 50, y: 50 } : null),
    } as MapView);

    expect(rects).toHaveLength(1);
    expect(ctx.fillStyle).toBe(TEXT_DIM);
  });
});
