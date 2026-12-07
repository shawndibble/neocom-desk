import { useEffect } from 'react';
import { nextEveOccurrence } from '@/engine/route/arriveBy';
import { eveTimeOfDay } from '@/lib/eveTime';
import { useNow } from '@/lib/useNow';
import { useRouteArriveBy } from './routeJumpSettings';

const TIME_OF_DAY = /^(\d{1,2}):(\d{2})$/;

export interface RouteArriveBy {
  arriveAt: number | null;
  time: string;
  now: number;
  setTime: (time: string) => void;
}

export function useArriveBy(): RouteArriveBy {
  const stored = useRouteArriveBy((state) => state.value);
  const now = useNow();
  useEffect(() => {
    void useRouteArriveBy.getState().hydrate();
  }, []);
  const arriveAt = stored !== null && stored > now ? stored : null;
  return {
    arriveAt,
    time: arriveAt === null ? '' : eveTimeOfDay(arriveAt),
    now,
    setTime: (time) => {
      const match = TIME_OF_DAY.exec(time);
      const next =
        match && Number(match[1]) < 24 && Number(match[2]) < 60
          ? nextEveOccurrence(Number(match[1]), Number(match[2]), Date.now())
          : null;
      void useRouteArriveBy.getState().setValue(next);
    },
  };
}
