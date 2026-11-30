import { useCallback, useEffect, useEffectEvent, useRef } from 'react';
import type { WalletJournalEntry } from '@/esi/endpoints';
import {
  MAX_FLEET_SHARES,
  MAX_OPEN_PAYOUTS_PER_MEMBER,
  type FleetShare,
} from '@/engine/communities/fleetPayouts';
import {
  autoTickKey,
  autoTickShareIds,
  type ShareLink,
} from '@/engine/communities/fleetShareWallet';
import { hasWalletScope, loadWalletJournalHistory } from '@/features/character/wallet';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { createLocalSetting } from '@/lib/useLocalSetting';
import { setFleetShareDone } from './fleetPayoutStore';

const MAX_REMEMBERED = MAX_FLEET_SHARES * MAX_OPEN_PAYOUTS_PER_MEMBER;

const isStringList = (raw: unknown): raw is string[] =>
  Array.isArray(raw) && raw.every((key) => typeof key === 'string');

const touchedShares = createLocalSetting<string[]>({
  key: 'fleetSharesTouched',
  defaultValue: [],
  parse: (raw) => (isStringList(raw) ? raw : null),
});

async function loadTouchedShares(): Promise<ReadonlySet<string>> {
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

export function useAutoTickShares({
  characterId,
  communityId,
  payoutId,
  shares,
  links,
  onTicked,
  onFailed,
}: {
  characterId: number;
  communityId: string;
  payoutId: string;
  shares: readonly FleetShare[] | null;
  links: ReadonlyMap<string, ShareLink>;
  onTicked: () => void;
  onFailed: () => void;
}): void {
  const skipped = useRef(new Set<string>());
  const live = useRef<string | null>(null);
  useEffect(() => {
    live.current = `${characterId}:${communityId}:${payoutId}`;
    return () => {
      live.current = null;
    };
  }, [characterId, communityId, payoutId]);
  const ticked = useEffectEvent(onTicked);
  const failed = useEffectEvent(onFailed);

  useEffect(() => {
    if (!shares || links.size === 0) return;
    const owner = `${characterId}:${communityId}:${payoutId}`;
    const still = () => live.current === owner;
    void (async () => {
      const touched = await loadTouchedShares();
      const ids = autoTickShareIds(payoutId, shares, links, touched).filter(
        (id) => !skipped.current.has(autoTickKey(payoutId, id))
      );
      if (ids.length === 0) return;
      for (const id of ids) skipped.current.add(autoTickKey(payoutId, id));
      const results = await Promise.allSettled(
        ids.map((id) => setFleetShareDone(characterId, communityId, payoutId, id, true))
      );
      const done = ids.filter((_, i) => results[i].status === 'fulfilled');
      await rememberTouchedShares(done.map((id) => autoTickKey(payoutId, id)));
      if (!still()) return;
      if (done.length < ids.length) failed();
      if (done.length > 0) ticked();
    })().catch(() => {
      if (still()) failed();
    });
  }, [characterId, communityId, payoutId, shares, links]);
}
