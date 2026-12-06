import type { AppraisalNetFees } from './appraisal';
import type { CargoHold, HoldKind } from './cargoHolds';
import type { LegPlan } from './haulingLoop';
import type { LadderLevel } from './haulingMarket';
import {
  holdUses,
  planTrip,
  postsOrder,
  type HoldUse,
  type TripCandidate,
  type TripLine,
  type TripOverride,
  type TripPlan,
} from './haulingPlan';

export interface CarryRow {
  candidate: TripCandidate;
  profitPerUnit: number;
  suggestedUnits: number;
}

export interface CarryLine extends TripLine {
  buyAt: string;
  sellAt: string;
  candidate: TripCandidate;
}

export interface CarryLegPlan extends LegPlan {
  bought: CarryLine[];
  carriedIn: CarryLine[];
  holds: HoldUse[];
  binding: TripPlan['binding'];
}

export interface CarryInput {
  path: readonly string[];
  hubs: ReadonlySet<string>;
  lane: (from: string, to: string) => readonly CarryRow[];
  jumps: (from: string, to: string) => number | null;
  holds: readonly CargoHold[] | null;
  budget: number | null;
  fees: AppraisalNetFees;
  orderSlots?: number | null;
  topUp?: (from: string, to: string) => readonly CarryRow[];
}

type Pick = { candidate: TripCandidate; to: string; rank: number };

const NONE: ReadonlySet<number> = new Set();

const NO_OVERRIDES: ReadonlyMap<number, TripOverride> = new Map();

function dropUnits(ladder: readonly LadderLevel[], units: number): LadderLevel[] {
  let left = units;
  return ladder.flatMap((level) => {
    const take = Math.min(left, level.units);
    left -= take;
    return level.units > take ? [{ ...level, units: level.units - take }] : [];
  });
}

function withDemandLeft(candidate: TripCandidate, sold: number): TripCandidate {
  if (sold <= 0) return candidate;
  if (candidate.destBuyLadder !== undefined)
    return { ...candidate, destBuyLadder: dropUnits(candidate.destBuyLadder, sold) };
  return candidate.demandCapUnits === null
    ? candidate
    : { ...candidate, demandCapUnits: Math.max(0, candidate.demandCapUnits - sold) };
}

const carriedM3 = (aboard: readonly CarryLine[], kind: HoldKind) =>
  aboard.reduce(
    (sum, line) =>
      sum + line.placements.reduce((m3, p) => (p.kind === kind ? m3 + p.volumeM3 : m3), 0),
    0
  );

export function planCarry(input: CarryInput): (CarryLegPlan | null)[] {
  const { path, hubs, lane, jumps, fees } = input;
  const shipHolds = holdUses(input.holds);
  const hasShip = shipHolds.length > 0;
  const legJumps = path.slice(1).map((to, i) => jumps(path[i]!, to));
  const sold = new Map<string, number>();
  const soldKey = (candidate: TripCandidate, hub: string) =>
    `${candidate.typeId}>${hub}>${postsOrder(candidate) ? 'order' : 'now'}`;
  const legs: (CarryLegPlan | null)[] = [];
  let aboard: CarryLine[] = [];
  let left = input.budget;
  let slotsLeft = input.orderSlots ?? null;

  for (const [i, from] of path.slice(0, -1).entries()) {
    aboard = aboard.filter((line) => line.sellAt !== from);
    if (!hubs.has(from) || !hubs.has(path[i + 1]!)) {
      legs.push(null);
      continue;
    }

    const targets = path.flatMap((hub, j) => (j > i && hubs.has(hub) && hub !== from ? [j] : []));
    const known = legJumps.slice(i, targets.at(-1)).every((n) => n !== null);
    const span = (j: number) =>
      Math.max(1, known ? legJumps.slice(i, j).reduce<number>((s, n) => s + (n ?? 0), 0) : j - i);
    const carried = shipHolds.map((h) => carriedM3(aboard, h.kind));
    const free = shipHolds.map((h, k) => ({
      kind: h.kind,
      capacityM3: Math.max(0, h.capacityM3 - carried[k]!),
    }));
    const freeM3 = free.reduce((sum, h) => sum + h.capacityM3, 0);
    const full = hasShip && freeM3 <= 1e-9;

    const pickBest = (source: CarryInput['lane'], room: number, skip: ReadonlySet<number>) => {
      const best = new Map<number, Pick>();
      for (const j of targets) {
        const to = path[j]!;
        const weight = hasShip ? span(j) / span(i + 1) : 1;
        for (const row of source(from, to)) {
          const typeId = row.candidate.typeId;
          if (skip.has(typeId)) continue;
          const used = sold.get(soldKey(row.candidate, to)) ?? 0;
          const fits =
            hasShip && row.candidate.unitVolumeM3 > 0 ? room / row.candidate.unitVolumeM3 : Infinity;
          const units = Math.min(row.suggestedUnits - used, fits);
          if (units <= 0) continue;
          const rank = (row.profitPerUnit * units) / weight;
          const held = best.get(typeId);
          if (!held || rank > held.rank)
            best.set(typeId, {
              candidate: { ...withDemandLeft(row.candidate, used), spaceWeight: weight },
              to,
              rank,
            });
        }
      }
      return best;
    };
    const boughtFrom = (trip: TripPlan, picks: ReadonlyMap<number, Pick>): CarryLine[] =>
      trip.lines
        .filter((line) => line.quantity > 0)
        .map((line) => {
          const pick = picks.get(line.typeId)!;
          return { ...line, buyAt: from, sellAt: pick.to, candidate: pick.candidate };
        });

    const picks = pickBest(lane, freeM3, NONE);
    const trip = planTrip({
      candidates: full ? [] : [...picks.values()].map((p) => p.candidate),
      holds: free,
      budgetIsk: left,
      fees,
      overrides: NO_OVERRIDES,
      orderSlots: slotsLeft,
    });
    const listed = boughtFrom(trip, picks);
    const used = (kind: HoldKind) => trip.holds.find((t) => t.kind === kind)?.usedM3 ?? 0;
    const roomAfter = free.map((h) => ({
      kind: h.kind,
      capacityM3: Math.max(0, h.capacityM3 - used(h.kind)),
    }));
    const roomAfterM3 = roomAfter.reduce((sum, h) => sum + h.capacityM3, 0);
    const budgetAfter = left === null ? null : left - trip.totals.cost;
    const topUp =
      input.topUp && (!hasShip || roomAfterM3 > 1e-9) && (budgetAfter === null || budgetAfter > 0)
        ? (() => {
            const extras = pickBest(
              input.topUp,
              roomAfterM3,
              new Set(listed.map((line) => line.typeId))
            );
            const extraTrip = planTrip({
              candidates: [...extras.values()].map((p) => p.candidate),
              holds: roomAfter,
              budgetIsk: budgetAfter,
              fees,
              overrides: NO_OVERRIDES,
            });
            return { trip: extraTrip, lines: boughtFrom(extraTrip, extras) };
          })()
        : null;
    const added = topUp?.lines ?? [];
    const bought = [...listed, ...added];
    for (const line of bought) {
      const key = soldKey(line.candidate, line.sellAt);
      sold.set(key, (sold.get(key) ?? 0) + line.quantity);
    }
    const orders = bought.filter((line) => postsOrder(line.candidate)).length;
    const cost = trip.totals.cost + (topUp?.trip.totals.cost ?? 0);
    legs.push({
      profit: trip.totals.profit + (topUp?.trip.totals.profit ?? 0),
      orders,
      cost,
      bought,
      carriedIn: aboard,
      holds: shipHolds.map((h, k) => ({
        ...h,
        usedM3:
          carried[k]! +
          used(h.kind) +
          (topUp?.trip.holds.find((t) => t.kind === h.kind)?.usedM3 ?? 0),
      })),
      binding: full
        ? 'space'
        : added.length > 0
          ? (topUp!.trip.binding ?? trip.binding)
          : trip.binding,
    });
    aboard = [...aboard, ...bought];
    if (left !== null) left = Math.max(0, left - cost);
    if (slotsLeft !== null) slotsLeft -= orders;
  }
  return legs;
}
