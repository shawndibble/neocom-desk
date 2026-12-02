import type { ComponentType } from 'react';

interface OverlayModule {
  default: ComponentType;
  order: number;
}

const modules = import.meta.glob<OverlayModule>('./*Overlay.tsx', { eager: true });

export const MAP_OVERLAYS: readonly ComponentType[] = Object.values(modules)
  .sort((a, b) => a.order - b.order)
  .map((m) => m.default);
