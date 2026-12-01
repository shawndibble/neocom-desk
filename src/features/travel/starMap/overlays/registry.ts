import type { ComponentType } from 'react';

const modules = import.meta.glob<{ default: ComponentType }>('./*Overlay.tsx', { eager: true });

export const MAP_OVERLAYS: readonly ComponentType[] = Object.keys(modules)
  .sort()
  .map((path) => modules[path].default);
