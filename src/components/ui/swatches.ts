export const SWATCHES = [
  'blue',
  'violet',
  'pink',
  'orange',
  'gold',
  'lime',
  'green',
  'teal',
] as const;

export type Swatch = (typeof SWATCHES)[number];

export const SWATCH_TOKEN: Record<Swatch, string> = {
  blue: 'calendar-event',
  violet: 'mercenary-den',
  pink: 'contract-expiry',
  orange: 'industry-job',
  gold: 'structure-fuel',
  lime: 'order-expiry',
  green: 'structure-timer',
  teal: 'planet-extraction',
};

export const SWATCH_TEXT_CLASS: Record<Swatch, string> = {
  blue: 'text-kind-calendar-event',
  violet: 'text-kind-mercenary-den',
  pink: 'text-kind-contract-expiry',
  orange: 'text-kind-industry-job',
  gold: 'text-kind-structure-fuel',
  lime: 'text-kind-order-expiry',
  green: 'text-kind-structure-timer',
  teal: 'text-kind-planet-extraction',
};

export const SWATCH_BG_CLASS: Record<Swatch, string> = {
  blue: 'bg-kind-calendar-event',
  violet: 'bg-kind-mercenary-den',
  pink: 'bg-kind-contract-expiry',
  orange: 'bg-kind-industry-job',
  gold: 'bg-kind-structure-fuel',
  lime: 'bg-kind-order-expiry',
  green: 'bg-kind-structure-timer',
  teal: 'bg-kind-planet-extraction',
};

export const SWATCH_HEX: Record<Swatch, string> = {
  blue: '#7e9cfd',
  violet: '#c88be9',
  pink: '#f2879f',
  orange: '#e59a55',
  gold: '#b8a858',
  lime: '#c9d96a',
  green: '#88b078',
  teal: '#6fdecd',
};

const KNOWN: ReadonlySet<unknown> = new Set(SWATCHES);

export function parseSwatch(raw: unknown): Swatch | null {
  return KNOWN.has(raw) ? (raw as Swatch) : null;
}
