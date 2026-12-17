import { useMemo } from 'react';
import {
  useCurrentSystem,
  useJumpRangeFilter,
  type JumpDistanceStatus,
} from '@/features/route/currentSystem';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadNpcStations } from '@/sde/loadMarketSde';
import { loadNpcCorporations } from '@/sde/npcCorporations';
import { nearestNpcStation, type NearestNpcStation } from './nearestNpcStation';
import { storeHostIds } from './storeHosts';

export interface NearestStationState {
  loading: boolean;
  station: NearestNpcStation | null;
  jumpsStatus: JumpDistanceStatus;
}

export function useNearestStation(corporationId: number | null): NearestStationState {
  const current = useCurrentSystem();
  const { jumps, jumpsStatus } = useJumpRangeFilter(current, 'any');
  const stations = useKeyedLoad(corporationId === null ? null : 'npcStations', loadNpcStations);
  const list = stations.status === 'ready' ? stations.data : null;

  const station = useMemo(
    () => (corporationId === null || !list ? null : nearestNpcStation(corporationId, list, jumps)),
    [corporationId, list, jumps]
  );
  return {
    loading: corporationId !== null && stations.status === 'loading',
    station,
    jumpsStatus,
  };
}

export function useStoreHostNames(corporationId: number): readonly string[] {
  const hosts = storeHostIds(corporationId);
  const corporations = useKeyedLoad(
    hosts.length === 0 ? null : 'npcCorporations',
    loadNpcCorporations
  );
  return useMemo(() => {
    if (corporations.status !== 'ready') return [];
    return hosts.map((id) => corporations.data.corporationById(id)?.name ?? `#${id}`);
  }, [corporations.status, corporations.data, hosts]);
}
