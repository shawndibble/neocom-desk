import { createLocalSetting } from '@/lib/useLocalSetting';

export type IdleExpectedMap = Readonly<Record<string, number>>;

export function parseIdleExpected(raw: unknown): IdleExpectedMap | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  return Object.fromEntries(
    Object.entries(raw).filter(
      (pair): pair is [string, number] => Number.isInteger(pair[1]) && (pair[1] as number) > 0
    )
  );
}

export const useIdleExpected = createLocalSetting<IdleExpectedMap>({
  key: 'piColonies.idleExpected',
  defaultValue: {},
  parse: parseIdleExpected,
});

export function setIdleExpected(planetId: number, count: number | null): void {
  const store = useIdleExpected.getState();
  const next = { ...store.value };
  if (count === null) delete next[planetId];
  else next[planetId] = count;
  void store.setValue(next);
}
