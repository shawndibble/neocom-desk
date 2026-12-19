import { parsePercent } from '@/lib/parsePercent';

export interface BurstBuff {
  id: number;
  kind: BurstKind;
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
  { id: 10, kind: 'shield', negative: true },
  {
    id: 11,
    kind: 'shield',
    negative: true,
  },
  { id: 12, kind: 'shield', negative: false },
  { id: 13, kind: 'armor', negative: true },
  {
    id: 14,
    kind: 'armor',
    negative: true,
  },
  { id: 15, kind: 'armor', negative: false },
  { id: 20, kind: 'skirmish', negative: true },
  { id: 21, kind: 'skirmish', negative: false },
  { id: 22, kind: 'skirmish', negative: false },
  { id: 60, kind: 'skirmish', negative: true },
  { id: 16, kind: 'information', negative: false },
  {
    id: 17,
    kind: 'information',
    negative: false,
  },
  { id: 18, kind: 'information', negative: false },
  {
    id: 19,
    kind: 'information',
    negative: true,
  },
  { id: 26, kind: 'information', negative: false },
  { id: 23, kind: 'mining', negative: false },
  {
    id: 24,
    kind: 'mining',
    negative: true,
  },
  { id: 25, kind: 'mining', negative: true },
  { id: 2516, kind: 'mining', negative: false },
  { id: 2517, kind: 'mining', negative: true },
  { id: 2464, kind: 'expedition', negative: false },
  {
    id: 2465,
    kind: 'expedition',
    negative: false,
  },
  { id: 2466, kind: 'expedition', negative: true },
  { id: 2468, kind: 'expedition', negative: false },
  { id: 2481, kind: 'expedition', negative: true },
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
}

export function buffWinner(
  landed: readonly BuffValue[],
  sources: readonly { name: string; buffs: readonly BuffValue[] }[],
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
  };
}
