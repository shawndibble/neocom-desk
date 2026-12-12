import { unpackMoves, type MoveEntry, type Riders } from './moves';
import type { Posed } from './pose';

export const STANCE_KINDS = ['defense', 'propulsion', 'sharpshooter'] as const;
export type StanceKind = (typeof STANCE_KINDS)[number];

const TURN_FIELDS = 4;
const SHIFT_FIELDS = 3;

export const isStanceKind = (kind: unknown): kind is StanceKind =>
  STANCE_KINDS.includes(kind as StanceKind);

const shiftKey = (from: StanceKind, to: StanceKind) => `${from}>${to}`;

export const STANCE_CLIPS: readonly string[] = [
  ...STANCE_KINDS,
  ...STANCE_KINDS.flatMap((from) =>
    STANCE_KINDS.filter((to) => to !== from).map((to) => shiftKey(from, to))
  ),
];

export type StanceEntry = Record<string, unknown>;

export interface Stances {
  parts: number[];
  clips: ReadonlyMap<string, Posed>;
  lengths: ReadonlyMap<string, number>;
}

export function unpackStances(
  entry: StanceEntry | null | undefined,
  moves: MoveEntry | null | undefined,
  vertices: number,
  lights: number,
  riders: Riders
): Stances | null {
  if (!entry || !moves || !Array.isArray(entry.bones) || !Array.isArray(moves.bones)) return null;
  const parts = entry.bones as unknown[];
  const count = moves.bones.length;
  const isPart = (part: unknown): part is number =>
    Number.isInteger(part) && (part as number) >= 1 && (part as number) <= count;
  if (parts.length === 0 || !parts.every(isPart) || new Set(parts).size !== parts.length)
    return null;
  const { carries: _carries, ...idle } = moves;
  void _carries;
  const clips = new Map<string, Posed>();
  const lengths = new Map<string, number>();
  for (const clip of STANCE_CLIPS) {
    const rows = entry[clip];
    if (!Array.isArray(rows) || rows.length !== parts.length) return null;
    const bones = moves.bones.slice();
    parts.forEach((part, i) => {
      bones[part - 1] = rows[i] as number[];
    });
    const posed = unpackMoves({ ...idle, bones }, vertices, lights, riders);
    if (posed === null) return null;
    clips.set(clip, posed);
    lengths.set(clip, Math.max(...parts.map((part) => bones[part - 1]![3]!)));
  }
  return { parts, clips, lengths };
}

export function overlayParts(into: Posed, from: Posed, parts: readonly number[]): void {
  for (const part of parts) {
    for (let field = 0; field < TURN_FIELDS; field++)
      into.turns[part * TURN_FIELDS + field] = from.turns[part * TURN_FIELDS + field]!;
    for (let field = 0; field < SHIFT_FIELDS; field++)
      into.shifts[part * SHIFT_FIELDS + field] = from.shifts[part * SHIFT_FIELDS + field]!;
  }
}

export interface StanceFrame {
  clip: string;
  seconds: number | null;
}

export class StanceDirector {
  private at: StanceKind;
  private to: StanceKind | null = null;
  private since = 0;
  private next: StanceKind | null = null;

  constructor(
    kind: StanceKind,
    private readonly length: (clip: string) => number
  ) {
    this.at = kind;
  }

  get kind(): StanceKind {
    return this.next ?? this.to ?? this.at;
  }

  request(kind: StanceKind, seconds: number, animate: boolean): void {
    if (!animate) {
      this.at = kind;
      this.to = this.next = null;
      return;
    }
    if (this.to !== null) {
      this.next = kind === this.to ? null : kind;
      return;
    }
    if (kind !== this.at) this.start(kind, seconds);
  }

  moving(seconds: number): boolean {
    this.settle(seconds);
    return this.to !== null;
  }

  frame(seconds: number): StanceFrame {
    this.settle(seconds);
    if (this.to === null) return { clip: this.at, seconds };
    const clip = shiftKey(this.at, this.to);
    return { clip, seconds: Math.max(0, seconds - this.since) };
  }

  private start(kind: StanceKind, seconds: number) {
    this.to = kind;
    this.since = seconds;
  }

  private settle(seconds: number) {
    while (this.to !== null && seconds - this.since >= this.length(shiftKey(this.at, this.to))) {
      const ended = this.since + this.length(shiftKey(this.at, this.to));
      this.at = this.to;
      this.to = null;
      const next = this.next;
      this.next = null;
      if (next !== null && next !== this.at) this.start(next, ended);
    }
  }
}
