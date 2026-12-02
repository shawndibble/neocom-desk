import { clamp } from '@/engine/math';
import type { Camera } from '@/engine/starMap/camera';
import type { StarMapModel } from '@/engine/starMap/model';
import { REGION_GAP } from '@/engine/starMap/regionLayout';

export const MAP_BG = '#0a0e14';
export const TEXT = '#dee7ee';
export const TEXT_DIM = '#95a3b4';
export const SLATE = '#586c86';
export const DANGER_COLOR = '#ff7369';

const MARK_BASE_SCALE = 1.6;

interface Scene {
  camera: Camera;
  model: StarMapModel;
}

export function dotScale({ camera, model }: Scene): number {
  return clamp(model.regionView ? (REGION_GAP * camera.z) / 20 : camera.z * 4, 0.7, 3.2);
}

export const dotRadius = (r: number, scale: number): number => Math.max(1.5, r * scale);

export function markScale(view: Scene): number {
  return Math.max(1, dotScale(view) / MARK_BASE_SCALE);
}

const FALLBACK_FONT = 'system-ui, sans-serif';
let fontFamily: string | null = null;

export function mapFont(spec: string): string {
  fontFamily ??=
    getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() ||
    FALLBACK_FONT;
  return `${spec} ${fontFamily}`;
}

export function halo(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string
): void {
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

export function circlesPath(
  ctx: CanvasRenderingContext2D,
  pts: Iterable<{ x: number; y: number }>,
  r: number
): void {
  for (const p of pts) {
    ctx.moveTo(p.x + r, p.y);
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  }
}
