import type { ComponentType } from 'react';
import type { PanelSectionProps } from './types';

interface SectionModule {
  default: ComponentType<PanelSectionProps>;
  order: number;
}

const PUBLIC = [
  './factsSection.tsx',
  './costIndexSection.tsx',
  './gateKillsSection.tsx',
  './contentsSection.tsx',
];

const modules = import.meta.glob<SectionModule>('./*Section.tsx', { eager: true });

export const PUBLIC_PANEL_SECTIONS: readonly ComponentType<PanelSectionProps>[] = Object.entries(
  modules
)
  .filter(([path]) => PUBLIC.includes(path))
  .map(([, m]) => m)
  .sort((a, b) => a.order - b.order)
  .map((m) => m.default);
