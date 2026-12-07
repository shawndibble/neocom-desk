import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useCharacterIdsWithScopes } from '@/app/characterIdsWithScopes';
import { requiredScopesForEndpoints } from '@/esi/registry';
import { OPEN_IN_EVE_ENDPOINTS } from '@/features/openInEve/sendOpenInEve';
import type { MarketOrder } from '@/esi/endpoints';
import { MINUTE_MS } from '@/lib/age';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { idsOfKey, loadCharacterSystems } from './characterSystems';
import { ownOrderIdSet, type OpenOrderRow } from './openOrdersModel';
import type { OpenOrdersPageSnapshot } from './openOrdersPageSnapshot';
import { workThroughQueue } from './workThrough';
import { useWorkThrough, useWorkThroughStartParam } from './useWorkThrough';
import type { WorkThroughContextValue } from './workThroughContext';

interface UseOpenOrdersWorkThroughOptions {
  sortedRows: readonly OpenOrderRow[];
  data: OpenOrdersPageSnapshot | null;
  snapshot: OpenOrdersPageSnapshot | null;
  ordersByOrderId: ReadonlyMap<number, MarketOrder>;
  rowCount: number;
}

export function useOpenOrdersWorkThrough({
  sortedRows,
  data,
  snapshot,
  ordersByOrderId,
  rowCount,
}: UseOpenOrdersWorkThroughOptions) {
  const characterKey = useMemo(
    () => [...new Set(sortedRows.map((row) => row.characterId))].sort((a, b) => a - b).join(','),
    [sortedRows]
  );
  const loadSystems = useCallback(
    () => loadCharacterSystems(idsOfKey(characterKey)),
    [characterKey]
  );
  const characterSystems = useWindowedLoad(
    characterKey === '' ? null : characterKey,
    loadSystems,
    MINUTE_MS
  );
  const systemsByCharacter = characterSystems.data;
  const locationsPending = characterSystems.status === 'loading';
  const workQueue = useMemo(
    () => (locationsPending ? [] : workThroughQueue(sortedRows, systemsByCharacter)),
    [sortedRows, systemsByCharacter, locationsPending]
  );
  const openInEveCharacterIds = useCharacterIdsWithScopes(
    requiredScopesForEndpoints(OPEN_IN_EVE_ENDPOINTS)
  );
  const canOpenInEve = useCallback(
    (characterId: number) => openInEveCharacterIds?.has(characterId) ?? false,
    [openInEveCharacterIds]
  );
  const ownOrderIds = useMemo(
    () => (data ? ownOrderIdSet(data.openOrders) : new Set<number>()),
    [data]
  );
  const fetchedAtByCharacter = useMemo(
    () => new Map((snapshot?.openOrders.entries ?? []).map((e) => [e.characterId, e.fetchedAt])),
    [snapshot]
  );
  const workThrough = useWorkThrough({
    queue: workQueue,
    ownOrderIds,
    ordersById: ordersByOrderId,
    fetchedAtByCharacter,
  });
  const workCurrentId = workThrough.currentId;
  const workCurrent = workCurrentId === null ? null : workThrough.progress.current;
  const startRequested = useWorkThroughStartParam();
  const startedFromLink = useRef(false);
  const { start: startWorkThrough } = workThrough;
  useEffect(() => {
    if (!startRequested || startedFromLink.current || rowCount === 0) return;
    startedFromLink.current = true;
    startWorkThrough();
  }, [startRequested, rowCount, startWorkThrough]);
  useEffect(() => {
    if (workCurrentId === null) return;
    document
      .querySelector(`[data-row-key="${workCurrentId}"]`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [workCurrentId]);
  const manyOwners = useMemo(
    () => new Set(workQueue.map((row) => row.characterId)).size > 1,
    [workQueue]
  );
  const workThroughContext = useMemo<WorkThroughContextValue>(
    () => ({ workThrough, canOpenInEve, manyOwners }),
    [workThrough, canOpenInEve, manyOwners]
  );
  return { workCurrentId, workCurrent, workThroughContext };
}
