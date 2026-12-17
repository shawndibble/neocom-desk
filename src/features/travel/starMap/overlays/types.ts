import type { Camera, Size } from '@/engine/starMap/camera';
import type { StarMapModel } from '@/engine/starMap/model';
import type { DotStyle, LegendEntry } from '../layers/types';

export interface MapView {
  ctx: CanvasRenderingContext2D;
  size: Size;
  camera: Camera;
  model: StarMapModel;
  selectedId: number | null;
  toScreen: (systemId: number) => { x: number; y: number } | null;
  figureOf: (systemId: number) => { text: string; color?: string } | null;
  dotOf: (systemId: number) => DotStyle | null;
}

export interface OverlayFrame {
  id: string;
  order: number;
  drawUnder?: (view: MapView) => void;
  draw?: (view: MapView) => void;
  labelIds?: readonly number[];
  labelGap?: number;
  figureInDotIds?: ReadonlySet<number>;
  labelNotes?: ReadonlyMap<number, string>;
  focusNotes?: ReadonlyMap<number, string>;
  focusIds?: ReadonlySet<number>;
  zoomLabelIds?: ReadonlySet<number>;
  fitIds?: readonly number[];
  legend?: readonly LegendEntry[];
}
