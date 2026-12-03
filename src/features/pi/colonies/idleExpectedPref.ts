import { isId, isPlainRecord } from '@/engine/guards';
import { createLocalSetting } from '@/lib/useLocalSetting';

export type IdleExpectedMap = Readonly<Record<string, number>>;

export function parseIdleExpected(raw: unknown): IdleExpectedMap | null {
  if (!isPlainRecord(raw)) return null;
  return Object.fromEntries(
    Object.entries(raw).filter((pair): pair is [string, number] => isId(pair[1]))
  );
}

export const useIdleExpected = createLocalSetting<IdleExpectedMap>({
  key: 'piColonies.idleExpected',
  defaultValue: {},
  parse: parseIdleExpected,
});

export function setIdleExpected(colonyKey: string, count: number | null): void {
  const store = useIdleExpected.getState();
  const next = { ...store.value };
  if (count === null) delete next[colonyKey];
  else next[colonyKey] = count;
  void store.setValue(next);
}
