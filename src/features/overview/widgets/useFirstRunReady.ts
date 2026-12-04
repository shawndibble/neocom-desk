import { useEffect, useState } from 'react';
import { db } from '@/db';
import { isSyncConfigured } from '@/app/syncStatus';
import { subscribeSyncStatus, type SyncStatus } from '@/sync/status';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useOnline } from '@/stores/network';
import { FIRST_PULL_WAIT_MS, syncSettled } from './firstRun';
import { LEGACY_SYNCED_OVERVIEW_LAYOUT_KEY, OVERVIEW_LAYOUT_KEY } from './layoutKeys';
import { parseLayout } from './layoutStore';

const INITIAL: SyncStatus = { state: 'idle', lastSyncedAt: null, error: null };

export function useFirstRunReady(hydrated: boolean, layoutKey = OVERVIEW_LAYOUT_KEY): boolean {
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  const syncConfigured = isSyncConfigured();
  const [status, setStatus] = useState<SyncStatus>(INITIAL);
  const online = useOnline();
  const [waitedOut, setWaitedOut] = useState(false);
  const [rowChecked, setRowChecked] = useState<'pending' | 'absent' | 'present'>('pending');

  useEffect(() => {
    if (!syncConfigured) return;
    return subscribeSyncStatus((next) => {
      if (next.characterId === undefined || next.characterId === activeCharacterId) {
        setStatus(next);
      }
    });
  }, [syncConfigured, activeCharacterId]);

  useEffect(() => {
    if (!syncConfigured) return;
    const timer = setTimeout(() => setWaitedOut(true), FIRST_PULL_WAIT_MS);
    return () => clearTimeout(timer);
  }, [syncConfigured]);

  const settled = syncSettled({
    syncConfigured,
    state: status.state,
    lastSyncedAt: status.lastSyncedAt,
    online,
    waitedOut,
  });

  useEffect(() => {
    if (!hydrated || !settled) return;
    let cancelled = false;
    const keys =
      layoutKey === OVERVIEW_LAYOUT_KEY
        ? [OVERVIEW_LAYOUT_KEY, LEGACY_SYNCED_OVERVIEW_LAYOUT_KEY]
        : [layoutKey];
    void db.settings
      .bulkGet(keys)
      .then((rows) => {
        if (cancelled) return;
        const present = rows.some((row) => row !== undefined && parseLayout(row.value) !== null);
        setRowChecked(present ? 'present' : 'absent');
      })
      .catch(() => {
        if (!cancelled) setRowChecked('absent');
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, settled, layoutKey]);

  return hydrated && settled && rowChecked === 'absent';
}
