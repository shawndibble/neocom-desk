import type { Camera, Size } from '@/engine/starMap/camera';
import type { StarMapModel } from '@/engine/starMap/model';
import type { LegendEntry } from '../layers/types';

export interface MapView {
  ctx: CanvasRenderingContext2D;
  size: Size;
  camera: Camera;
  model: StarMapModel;
  selectedId: number | null;
  toScreen: (systemId: number) => { x: number; y: number } | null;
}

export interface HitTarget {
  x: number;
  y: number;
  radius: number;
  onHit: () => void;
}

export interface OverlayFrame {
  id: string;
  order: number;
  drawUnder?: (view: MapView) => void;
  draw?: (view: MapView) => void;
  labelIds?: readonly number[];
  labelGap?: number;
  labelNotes?: ReadonlyMap<number, string>;
  focusIds?: ReadonlySet<number>;
  zoomLabelIds?: ReadonlySet<number>;
  fitIds?: readonly number[];
  legend?: readonly LegendEntry[];
  hitTargets?: (view: MapView) => readonly HitTarget[];
}
