import { parsePercent } from '@/lib/parsePercent';

export interface BurstBuff {
  id: number;
  kind: BurstKind;
  name: string;
  negative: boolean;
}

export interface SeenBurst {
  buffId: number;
  percent: number;
}

export interface BuffValue {
  id: number;
  value: number;
}

export const BURST_KINDS = [
  'shield',
  'armor',
  'skirmish',
  'information',
  'mining',
  'expedition',
] as const;

export type BurstKind = (typeof BURST_KINDS)[number];

export const BURST_BUFFS: readonly BurstBuff[] = [
  { id: 10, kind: 'shield', name: 'Shield Resistance Bonus', negative: true },
  {
    id: 11,
    kind: 'shield',
    name: 'Shield Repair Modules: Duration & Capacitor-use bonus',
    negative: true,
  },
  { id: 12, kind: 'shield', name: 'Shield HP Bonus', negative: false },
  { id: 13, kind: 'armor', name: 'Armor Resistance Bonus', negative: true },
  {
    id: 14,
    kind: 'armor',
    name: 'Armor Repair Modules: Duration & Capacitor-use bonus',
    negative: true,
  },
  { id: 15, kind: 'armor', name: 'Armor HP Bonus', negative: false },
  { id: 20, kind: 'skirmish', name: 'Signature Radius bonus', negative: true },
  { id: 21, kind: 'skirmish', name: 'Propulsion disruption module range bonus', negative: false },
  { id: 22, kind: 'skirmish', name: 'AB/MWD module speed increase bonus', negative: false },
  { id: 60, kind: 'skirmish', name: 'Agility bonus', negative: true },
  { id: 16, kind: 'information', name: 'Scan Resolution bonus', negative: false },
  {
    id: 17,
    kind: 'information',
    name: 'Electronic Warfare modules: Range and Strength bonus',
    negative: false,
  },
  { id: 18, kind: 'information', name: 'Sensor Strength bonus', negative: false },
  {
    id: 19,
    kind: 'information',
    name: 'Remote Sensor Dampener / Remote Weapon Disruption Resistance bonus',
    negative: true,
  },
  { id: 26, kind: 'information', name: 'Targeting Range bonus', negative: false },
  { id: 23, kind: 'mining', name: 'Mining module range bonus', negative: false },
  {
    id: 24,
    kind: 'mining',
    name: 'Mining Modules: Duration & Capacitor-use bonus',
    negative: true,
  },
  { id: 25, kind: 'mining', name: 'Mining crystal volatility bonus', negative: true },
  { id: 2516, kind: 'mining', name: 'Mining critical success chance bonus', negative: false },
  { id: 2517, kind: 'mining', name: 'Residue Probability Reduction', negative: true },
  { id: 2464, kind: 'expedition', name: 'Scan Probe Strength Bonus', negative: false },
  {
    id: 2465,
    kind: 'expedition',
    name: 'Directional scanner, hacking and salvager module range bonus',
    negative: false,
  },
  { id: 2466, kind: 'expedition', name: 'Scan Probe Deviation Bonus', negative: true },
  { id: 2468, kind: 'expedition', name: 'Analyzer Coherence Bonus', negative: false },
  { id: 2481, kind: 'expedition', name: 'Salvager Module Duration Bonus', negative: true },
];

const BY_ID = new Map(BURST_BUFFS.map((buff) => [buff.id, buff]));

export function burstBuff(id: number): BurstBuff | undefined {
  return BY_ID.get(id);
}

export function seenBuffs(seen: readonly SeenBurst[]): BuffValue[] {
  return seen.flatMap(({ buffId, percent }) => {
    const buff = BY_ID.get(buffId);
    return buff ? [{ id: buffId, value: buff.negative ? -percent : percent }] : [];
  });
}

export const MAX_SEEN_PERCENT = 1000;

export function isSeenPercent(percent: number): boolean {
  return percent > 0 && percent < MAX_SEEN_PERCENT;
}

export function parseSeenPercent(text: string): number | null {
  const percent = parsePercent(
    text
      .trim()
      .replace(/%$/, '')
      .replace(/^[+\-−]/, '')
  );
  return percent !== null && isSeenPercent(percent) ? percent : null;
}

export function strongestPerBuff(buffs: readonly BuffValue[]): BuffValue[] {
  const strongest = new Map<number, BuffValue>();
  for (const buff of buffs) {
    const held = strongest.get(buff.id);
    if (!held || Math.abs(buff.value) > Math.abs(held.value)) strongest.set(buff.id, buff);
  }
  return [...strongest.values()];
}

const SAME_STRENGTH = 0.05;

export interface BuffWinner {
  strength: number;
  source: string | null;
  typed: boolean;
}

export function buffWinner(
  landed: readonly BuffValue[],
  sources: readonly { name: string; buffs: readonly BuffValue[] }[],
  typed: readonly BuffValue[],
  buffId: number,
  strength: number
): BuffWinner | null {
  const won = landed.find((buff) => buff.id === buffId);
  if (!won || Math.abs(won.value) <= strength + SAME_STRENGTH) return null;
  const gave = (buffs: readonly BuffValue[]) =>
    buffs.some(
      (buff) =>
        buff.id === buffId && Math.abs(Math.abs(buff.value) - Math.abs(won.value)) < SAME_STRENGTH
    );
  return {
    strength: Math.abs(won.value),
    source: sources.find((source) => gave(source.buffs))?.name ?? null,
    typed: gave(typed),
  };
}
