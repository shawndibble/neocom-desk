import { readLocal, removeLocal, writeLocal } from '@/lib/safeLocalStorage';

export const SKY_BACKGROUNDS = ['amarr', 'caldari', 'gallente', 'minmatar', 'jove'] as const;

export type ShipBackground = 'default' | 'transparent' | (typeof SKY_BACKGROUNDS)[number];

export const SHIP_BACKGROUNDS: readonly ShipBackground[] = [
  'default',
  'transparent',
  ...SKY_BACKGROUNDS,
];

const FACTION_SKIES: Readonly<Record<number, ShipBackground>> = {
  500001: 'caldari',
  500002: 'minmatar',
  500003: 'amarr',
  500004: 'gallente',
  500010: 'caldari',
  500011: 'minmatar',
  500012: 'amarr',
  500018: 'caldari',
  500019: 'amarr',
  500020: 'gallente',
};

export function factionBackground(factionId: number | undefined): ShipBackground {
  return (factionId !== undefined && FACTION_SKIES[factionId]) || 'default';
}

const backgroundKey = (typeId: number) => `shipBackground.${typeId}`;

export function readBackground(typeId: number): ShipBackground | null {
  const saved = readLocal(backgroundKey(typeId));
  return SHIP_BACKGROUNDS.find((background) => background === saved) ?? null;
}

export function saveBackground(
  typeId: number,
  background: ShipBackground,
  factionDefault: ShipBackground
): void {
  if (background === factionDefault) removeLocal(backgroundKey(typeId));
  else writeLocal(backgroundKey(typeId), background);
}
