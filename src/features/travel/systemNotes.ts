import { parseSwatch, type Swatch } from '@/components/ui/swatches';
import { createSyncedSetting } from '@/lib/useSyncedSetting';

export const SYSTEM_NOTES_KEY = 'sync.systemNotes';

export const SYSTEM_NOTE_MAX_LENGTH = 500;

export interface SystemNote {
  text: string;
  updatedAt: number;
  color?: Swatch;
}

export type SystemNotes = Record<number, SystemNote>;

export function parseSystemNotes(raw: unknown): SystemNotes {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const notes: SystemNotes = {};
  for (const [key, value] of Object.entries(raw)) {
    const id = Number(key);
    if (!Number.isInteger(id) || id <= 0) continue;
    if (typeof value !== 'object' || value === null) continue;
    const { text, updatedAt } = value as Partial<SystemNote>;
    if (typeof text !== 'string' || typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) {
      continue;
    }
    const trimmed = text.trim().slice(0, SYSTEM_NOTE_MAX_LENGTH);
    if (trimmed === '') continue;
    const color = parseSwatch((value as { color?: unknown }).color);
    notes[id] = color ? { text: trimmed, updatedAt, color } : { text: trimmed, updatedAt };
  }
  return notes;
}

export function withSystemNote(
  notes: SystemNotes,
  systemId: number,
  text: string,
  now: number,
  color?: Swatch | null
): SystemNotes {
  const next = text.trim().slice(0, SYSTEM_NOTE_MAX_LENGTH);
  const current = notes[systemId];
  if (next === '') {
    if (current === undefined) return notes;
    const rest = { ...notes };
    delete rest[systemId];
    return rest;
  }
  const nextColor = color === undefined ? current?.color : (color ?? undefined);
  if (current?.text === next && current.color === nextColor) return notes;
  const updatedAt = current?.text === next ? current.updatedAt : now;
  return {
    ...notes,
    [systemId]: nextColor ? { text: next, updatedAt, color: nextColor } : { text: next, updatedAt },
  };
}

export function noteFirstLine(text: string): string {
  return (
    text
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line !== '') ?? ''
  );
}

export function noteHeadline(text: string, max: number): string {
  const points = Array.from(noteFirstLine(text));
  return points.length <= max ? points.join('') : `${points.slice(0, max - 1).join('')}…`;
}

export const useSystemNotes = createSyncedSetting<SystemNotes>({
  key: SYSTEM_NOTES_KEY,
  defaultValue: {},
  parse: parseSystemNotes,
});
