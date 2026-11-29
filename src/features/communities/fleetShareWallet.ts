import { useCallback } from 'react';
import type { WalletJournalEntry } from '@/esi/endpoints';
import { MAX_FLEET_SHARES, MAX_OPEN_PAYOUTS_PER_MEMBER } from '@/engine/communities/fleetPayouts';
import type { FleetShare } from '@/engine/communities/fleetPayouts';
import {
  autoTickKey,
  autoTickShareIds,
  type ShareWalletEntry,
} from '@/engine/communities/fleetShareWallet';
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

function remember(keys: readonly string[]): Promise<void> {
  const { value, setValue } = touchedShares.getState();
  return setValue(
    [...value.filter((key) => !keys.includes(key)), ...keys].slice(-MAX_REMEMBERED)
  ).catch(() => undefined);
}

export async function rememberTouchedShare(payoutId: string, shareId: string): Promise<void> {
  await touchedShares.getState().hydrate();
  await remember([autoTickKey(payoutId, shareId)]);
}

export async function claimAutoTicks(
  payoutId: string,
  shares: readonly FleetShare[],
  sent: ReadonlyMap<string, ShareWalletEntry>
): Promise<string[]> {
  await touchedShares.getState().hydrate();
  const ids = autoTickShareIds(payoutId, shares, sent, new Set(touchedShares.getState().value));
  if (ids.length > 0) await remember(ids.map((id) => autoTickKey(payoutId, id)));
  return ids;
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
