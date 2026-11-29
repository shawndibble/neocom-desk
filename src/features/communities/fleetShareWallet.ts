import { useCallback } from 'react';
import type { WalletJournalEntry } from '@/esi/endpoints';
import { MAX_FLEET_SHARES, MAX_OPEN_PAYOUTS_PER_MEMBER } from '@/engine/communities/fleetPayouts';
import { hasWalletScope, loadWalletJournalHistory } from '@/features/character/wallet';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { createLocalSetting } from '@/lib/useLocalSetting';

const MAX_REMEMBERED = MAX_FLEET_SHARES * MAX_OPEN_PAYOUTS_PER_MEMBER;

const touchedShares = createLocalSetting<string[]>({
  key: 'fleetSharesTouched',
  defaultValue: [],
  parse: (raw) =>
    Array.isArray(raw) && raw.every((key) => typeof key === 'string') ? (raw as string[]) : null,
});

export async function loadTouchedShares(): Promise<ReadonlySet<string>> {
  await touchedShares.getState().hydrate();
  return new Set(touchedShares.getState().value);
}

export async function rememberTouchedShares(keys: readonly string[]): Promise<void> {
  if (keys.length === 0) return;
  await touchedShares.getState().hydrate();
  const { value, setValue } = touchedShares.getState();
  await setValue(
    [...value.filter((key) => !keys.includes(key)), ...keys].slice(-MAX_REMEMBERED)
  ).catch(() => undefined);
}

export function useOwnWalletJournal(
  characterId: number,
  enabled: boolean
): readonly WalletJournalEntry[] | null {
  const load = useCallback(async () => {
    if (!(await hasWalletScope(characterId))) return [];
    return (await loadWalletJournalHistory(characterId)).cached?.data ?? [];
  }, [characterId]);
  const loaded = useKeyedLoad(enabled ? String(characterId) : null, load);
  return loaded.status === 'ready' ? loaded.data : null;
}
