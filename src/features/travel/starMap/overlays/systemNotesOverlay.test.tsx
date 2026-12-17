import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StarMapModel } from '@/engine/starMap/model';
import { useSystemNotes } from '@/features/travel/systemNotes';
import { StarMapContext, type MapTrip, type StarMapApi } from '../starMapContext';
import { SWATCH_HEX } from '@/components/ui/swatches';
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
    setBottomCover: () => {},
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
    vi.stubGlobal(
      'Path2D',
      class {
        addPath() {}
      }
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('draws nothing for a pilot with no notes', () => {
    expect(mount().filter(Boolean)).toEqual([]);
  });

  it('marks only noted systems with the note glyph and adds the clipped first line on focus, nothing else', () => {
    useSystemNotes.setState({
      value: { [TAMA]: { text: `\n gate camp at the ${'😀'.repeat(60)}\nsecond`, updatedAt: 1 } },
      hydrated: true,
    });
    const frame = mount().at(-1)!;

    expect(Object.keys(frame).sort()).toEqual(['draw', 'focusNotes', 'id', 'order']);
    const line = frame.focusNotes!.get(TAMA)!;
    expect(line.startsWith('gate camp at the 😀')).toBe(true);
    expect(Array.from(line)).toHaveLength(40);
    expect(line.endsWith('…')).toBe(true);

    const fills: string[] = [];
    const ctx = {
      fillStyle: '',
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      fill: () => fills.push(ctx.fillStyle as string),
    } as unknown as CanvasRenderingContext2D;
    frame.draw!({
      ctx,
      size: { width: 100, height: 100 },
      camera: { x: 0, y: 0, z: 0.25 },
      model: {} as StarMapModel,
      selectedId: null,
      toScreen: (id) => (id === TAMA || id === JITA ? { x: 50, y: 50 } : null),
      figureOf: () => null,
      dotOf: () => null,
    } as MapView);

    expect(fills).toEqual([TEXT_DIM]);
  });

  it('draws a colored note in its swatch and an uncolored one in grey', () => {
    useSystemNotes.setState({
      value: {
        [TAMA]: { text: 'camp', updatedAt: 1, color: 'pink' },
        [JITA]: { text: 'market', updatedAt: 1 },
      },
      hydrated: true,
    });
    const frame = mount().at(-1)!;
    const fills: string[] = [];
    const ctx = {
      fillStyle: '',
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      fill: () => fills.push(ctx.fillStyle as string),
    } as unknown as CanvasRenderingContext2D;
    frame.draw!({
      ctx,
      size: { width: 100, height: 100 },
      camera: { x: 0, y: 0, z: 0.25 },
      model: {} as StarMapModel,
      selectedId: null,
      toScreen: () => ({ x: 50, y: 50 }),
      figureOf: () => null,
      dotOf: () => null,
    } as MapView);
    expect(fills).toEqual([TEXT_DIM, SWATCH_HEX.pink]);
  });
});
