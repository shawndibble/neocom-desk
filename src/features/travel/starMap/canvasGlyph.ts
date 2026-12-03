import type { ComponentType } from 'react';

const GLYPH_BOX = 256;
const paths = new Map<ComponentType, Path2D>();

export function hasGlyph(icon: ComponentType): boolean {
  return paths.has(icon);
}

export function addGlyph(icon: ComponentType, host: Element): void {
  const path = new Path2D();
  for (const part of host.querySelectorAll('path')) {
    const d = part.getAttribute('d');
    if (d) path.addPath(new Path2D(d));
  }
  paths.set(icon, path);
}

export function drawGlyph(
  ctx: CanvasRenderingContext2D,
  icon: ComponentType,
  x: number,
  y: number,
  size: number,
  fill: string
): void {
  const path = paths.get(icon);
  if (!path) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / GLYPH_BOX, size / GLYPH_BOX);
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.restore();
}
