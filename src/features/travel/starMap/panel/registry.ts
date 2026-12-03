import type { ComponentType } from 'react';
import type { PanelSectionProps } from './types';

interface SectionModule {
  default: ComponentType<PanelSectionProps>;
  order: number;
}

const modules = import.meta.glob<SectionModule>('./*Section.tsx', { eager: true });

export const PANEL_SECTIONS: readonly ComponentType<PanelSectionProps>[] = Object.values(modules)
  .sort((a, b) => a.order - b.order)
  .map((m) => m.default);
