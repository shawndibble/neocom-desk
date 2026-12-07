import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { jumpWayFacts, type JumpDriveOptions, type JumpHop, type JumpStart } from './jumpLegs';

export interface ArriveBy {
  leaveBy: number | null;
  nowArrives: number;
  nowMarginMinutes: number;
  fatigueNow: number;
  fatigueAtLeaveBy: number | null;
}

type Drive = Pick<JumpDriveOptions, 'fuelPerLy' | 'distanceFactor'>;

export function arriveBy(
  hops: readonly JumpHop[],
  drive: Drive,
  start: JumpStart,
  clock: number,
  arriveAt: number
): ArriveBy {
  const now = clock - (clock % MINUTE_MS);
  const leavingAfter = (minutes: number) =>
    jumpWayFacts(hops, drive, {
      fatigueMinutes: Math.max(0, start.fatigueMinutes - minutes),
      cooldownMinutes: Math.max(0, start.cooldownMinutes - minutes),
    });
  const arrival = (minutes: number, arriveMinutes: number) =>
    now + (minutes + arriveMinutes) * MINUTE_MS;
  const nowFacts = leavingAfter(0);
  const nowArrives = arrival(0, nowFacts.arriveMinutes);
  let leaveMinutes = -1;
  let leaveFatigue: number | null = null;
  const latest = Math.max(0, Math.floor((arriveAt - now) / MINUTE_MS));
  for (let minutes = 0; minutes <= latest; minutes += 1) {
    const facts = minutes === 0 ? nowFacts : leavingAfter(minutes);
    if (arrival(minutes, facts.arriveMinutes) <= arriveAt) {
      leaveMinutes = minutes;
      leaveFatigue = facts.fatigueMinutes;
    }
  }
  return {
    leaveBy: leaveMinutes < 0 ? null : now + leaveMinutes * MINUTE_MS,
    nowArrives,
    nowMarginMinutes: (arriveAt - nowArrives) / MINUTE_MS,
    fatigueNow: nowFacts.fatigueMinutes,
    fatigueAtLeaveBy: leaveFatigue,
  };
}

export function nextEveOccurrence(hour: number, minute: number, now: number): number {
  const today = now - (now % DAY_MS) + (hour * 60 + minute) * MINUTE_MS;
  return today > now ? today : today + DAY_MS;
}
