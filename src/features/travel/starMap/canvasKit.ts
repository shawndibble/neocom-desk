import { clamp } from '@/engine/math';
import type { Camera } from '@/engine/starMap/camera';

export const MAP_BG = '#0a0e14';
export const TEXT = '#dee7ee';
export const TEXT_DIM = '#95a3b4';
export const SLATE = '#586c86';
export const DANGER_COLOR = '#ff7369';

const MARK_BASE_SCALE = 1.6;

interface Scene {
  camera: Camera;
}

export function dotScale({ camera }: Scene): number {
  return clamp(camera.z * 4, 0.7, 3.2);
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
  fill: string,
  dpr: number
): void {
  const snappedX = Math.round(x * dpr) / dpr;
  const snappedY = Math.round(y * dpr) / dpr;
  ctx.strokeText(text, snappedX, snappedY);
  ctx.fillStyle = fill;
  ctx.fillText(text, snappedX, snappedY);
}

const EQUAL_AREA_SIDE = Math.sqrt(Math.PI);

export function fillSquares(
  ctx: CanvasRenderingContext2D,
  pts: Iterable<{ x: number; y: number }>,
  r: number
): void {
  const side = r * EQUAL_AREA_SIDE;
  for (const p of pts) ctx.fillRect(p.x - side / 2, p.y - side / 2, side, side);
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

const GLYPH_BOX = 256;

export function glyphPath(host: Element): Path2D {
  const path = new Path2D();
  for (const part of host.querySelectorAll('path'))
    path.addPath(new Path2D(part.getAttribute('d')!));
  return path;
}

export function drawGlyph(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  x: number,
  y: number,
  size: number,
  fill: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / GLYPH_BOX, size / GLYPH_BOX);
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.restore();
}
