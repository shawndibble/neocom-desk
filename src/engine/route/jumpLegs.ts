import type { CharacterFatigue } from '@/esi/endpoints';
import { parseInstant } from '@/engine/esiInstant';
import { MINUTE_MS } from '@/lib/age';
import {
  COOLDOWN_CAP_MINUTES,
  decayFatigue,
  isUntargetable,
  jumpFatigue,
  jumpFuel,
  lightYearDistance,
  type JumpSystem,
} from './jumpDrive';
import { CostQueue, stepCostFor, type FindJumpRouteOptions, type JumpGraph } from './jumpRoute';

export interface JumpDriveOptions {
  rangeLy: number;
  fuelPerLy: number;
  distanceFactor: number;
}

export type HullJumpDrive = readonly [number, number, number];

const BLACK_OPS_GROUP_ID = 898;
const JUMP_FREIGHTER_GROUP_ID = 902;
const RANGE_GAIN_PER_LEVEL = 0.2;
const FUEL_CUT_PER_LEVEL = 0.1;

export function distanceFactorOf(groupId: number): number {
  return groupId === BLACK_OPS_GROUP_ID ? 0.25 : groupId === JUMP_FREIGHTER_GROUP_ID ? 0.1 : 1;
}

export function hullJumpDrive(
  groupId: number,
  [rangeLy, fuelTypeId, fuelPerLy]: HullJumpDrive,
  calibrationLevel = 5,
  conservationLevel = 5
): JumpDriveOptions & { fuelTypeId: number } {
  return {
    rangeLy: rangeLy * (1 + RANGE_GAIN_PER_LEVEL * calibrationLevel),
    fuelTypeId,
    fuelPerLy: fuelPerLy * (1 - FUEL_CUT_PER_LEVEL * conservationLevel),
    distanceFactor: distanceFactorOf(groupId),
  };
}

export function barredFromHighsec(groupId: number, hasDrive: boolean): boolean {
  return hasDrive && groupId !== BLACK_OPS_GROUP_ID && groupId !== JUMP_FREIGHTER_GROUP_ID;
}

export type JumpHop =
  | { kind: 'gate'; from: number; to: number }
  | { kind: 'jump'; from: number; to: number; distanceLy: number };

export type JumpLegRoute =
  { kind: 'route'; systems: number[]; hops: JumpHop[] } | { kind: 'no-route' };

const JUMP_FLAT_COST = 1.5;
const JUMP_COST_PER_LY = 0.05;
const UNDOCKED_LANDING_COST = 3;

const GATE_HOP_MINUTES = 1;

export function routeWithJumps(
  graph: JumpGraph,
  systems: readonly JumpSystem[],
  from: number,
  to: number,
  drive: Pick<JumpDriveOptions, 'rangeLy'>,
  options: FindJumpRouteOptions = {},
  docks: ReadonlySet<number> | null = null
): JumpLegRoute {
  if (
    from === to ||
    !graph.has(from) ||
    !graph.has(to) ||
    !(drive.rangeLy > 0) ||
    options.closed?.(from)
  ) {
    return { kind: 'no-route' };
  }
  const byId = new Map(systems.map((system) => [system.id, system]));
  const landings = systems
    .filter((system) => graph.has(system.id) && !isUntargetable(system))
    .sort((a, b) => a.x - b.x);
  const firstLandingAtOrAfter = (x: number) => {
    let low = 0;
    let high = landings.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (landings[mid].x < x) low = mid + 1;
      else high = mid;
    }
    return low;
  };
  const stepCost = stepCostFor({ ...options, extraConnections: undefined, freeSystems: undefined });
  const landingCost = (landingId: number) =>
    docks === null || landingId === to || docks.has(landingId) ? 0 : UNDOCKED_LANDING_COST;

  const best = new Map<number, number>([[from, 0]]);
  const cameFrom = new Map<number, { from: number; jump: boolean }>();
  const settled = new Set<number>();
  const queue = new CostQueue();
  queue.push(from, 0);
  const relax = (next: number, cost: number, via: number, jump: boolean) => {
    if (cost >= (best.get(next) ?? Number.POSITIVE_INFINITY)) return;
    best.set(next, cost);
    cameFrom.set(next, { from: via, jump });
    queue.push(next, cost);
  };

  for (let top = queue.pop(); top !== undefined; top = queue.pop()) {
    const { systemId, cost } = top;
    if (settled.has(systemId)) continue;
    settled.add(systemId);
    if (systemId === to) break;
    for (const neighbour of graph.get(systemId) ?? []) {
      if (graph.has(neighbour) && !options.closed?.(neighbour))
        relax(neighbour, cost + stepCost(neighbour, false), systemId, false);
    }
    const origin = byId.get(systemId);
    if (!origin) continue;
    for (let at = firstLandingAtOrAfter(origin.x - drive.rangeLy); at < landings.length; at += 1) {
      const landing = landings[at];
      if (landing.x > origin.x + drive.rangeLy) break;
      if (landing.id === systemId || settled.has(landing.id) || options.closed?.(landing.id))
        continue;
      const distanceLy = lightYearDistance(origin, landing);
      if (distanceLy > drive.rangeLy) continue;
      relax(
        landing.id,
        cost +
          JUMP_FLAT_COST +
          JUMP_COST_PER_LY * distanceLy +
          landingCost(landing.id) +
          stepCost(landing.id, false),
        systemId,
        true
      );
    }
  }
  if (!settled.has(to)) return { kind: 'no-route' };

  const path: number[] = [];
  const hops: JumpHop[] = [];
  for (let id = to; ;) {
    path.push(id);
    const step = cameFrom.get(id);
    if (!step) break;
    const a = byId.get(step.from);
    const b = byId.get(id);
    hops.push(
      step.jump && a && b
        ? { kind: 'jump', from: step.from, to: id, distanceLy: lightYearDistance(a, b) }
        : { kind: 'gate', from: step.from, to: id }
    );
    id = step.from;
  }
  path.reverse();
  hops.reverse();
  if (!hops.some((hop) => hop.kind === 'jump')) return { kind: 'no-route' };
  return { kind: 'route', systems: path, hops };
}

export interface JumpWayFacts {
  jumps: number;
  totalLy: number;
  fuel: number;
  fatigueMinutes: number;
  arriveMinutes: number;
  waits: JumpWait[];
}

export interface JumpWait {
  systemId: number;
  minutes: number;
}

export interface JumpStart {
  fatigueMinutes: number;
  cooldownMinutes: number;
}

const SAME_UPDATE_MS = MINUTE_MS;

export function jumpStartFromFatigue(fatigue: CharacterFatigue, now: number): JumpStart {
  const expire = parseInstant(fatigue.jump_fatigue_expire_date);
  if (expire === null || expire <= now) return { fatigueMinutes: 0, cooldownMinutes: 0 };
  const fatigueMinutes = (expire - now) / MINUTE_MS;
  const lastJump = parseInstant(fatigue.last_jump_date);
  const lastUpdate = parseInstant(fatigue.last_update_date);
  if (
    lastJump === null ||
    lastUpdate === null ||
    Math.abs(lastUpdate - lastJump) > SAME_UPDATE_MS
  ) {
    return { fatigueMinutes, cooldownMinutes: 0 };
  }
  const timerMinutes = Math.min(COOLDOWN_CAP_MINUTES, (expire - lastJump) / MINUTE_MS / 10);
  return {
    fatigueMinutes,
    cooldownMinutes: Math.max(0, (lastJump - now) / MINUTE_MS + timerMinutes),
  };
}

export function jumpWayFacts(
  hops: readonly JumpHop[],
  drive: Pick<JumpDriveOptions, 'fuelPerLy' | 'distanceFactor'>,
  start: JumpStart = { fatigueMinutes: 0, cooldownMinutes: 0 }
): JumpWayFacts {
  let jumps = 0;
  let totalLy = 0;
  let fuel = 0;
  let fatigue = start.fatigueMinutes;
  let wait = start.cooldownMinutes;
  let minutes = 0;
  let gateMinutes = 0;
  const waits: JumpWait[] = [];
  for (const hop of hops) {
    if (hop.kind === 'gate') {
      gateMinutes += GATE_HOP_MINUTES;
      continue;
    }
    jumps += 1;
    totalLy += hop.distanceLy;
    fuel += jumpFuel(hop.distanceLy, drive.fuelPerLy);
    const elapsed = Math.max(wait, gateMinutes);
    minutes += elapsed;
    if (elapsed > gateMinutes) waits.push({ systemId: hop.from, minutes: elapsed - gateMinutes });
    gateMinutes = 0;
    fatigue = decayFatigue(fatigue, elapsed);
    const result = jumpFatigue({
      fatigueMinutes: fatigue,
      distanceLy: hop.distanceLy,
      distanceFactor: drive.distanceFactor,
    });
    fatigue = result.fatigueMinutes;
    wait = result.cooldownMinutes;
  }
  return {
    jumps,
    totalLy,
    fuel,
    fatigueMinutes: fatigue,
    arriveMinutes: minutes + gateMinutes,
    waits,
  };
}
