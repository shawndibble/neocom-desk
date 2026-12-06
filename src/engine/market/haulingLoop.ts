export const HOME = 'home';

export interface LegPlan {
  profit: number;
  cost: number;
  orders?: number;
}

export interface LoopInput<P extends LegPlan> {
  hubs: readonly string[];
  start: string;
  budget: number | null;
  orderSlots?: number | null;
  jumps: (from: string, to: string) => number | null;
  planLeg: (from: string, to: string, budgetLeft: number | null, slotsLeft: number | null) => P;
  refine?: (path: readonly string[]) => readonly (P | null)[];
  visitAll?: boolean;
}

export interface LoopLeg<P extends LegPlan> {
  from: string;
  to: string;
  jumps: number | null;
  plan: P | null;
}

export interface SkippedHub {
  hub: string;
  reason: 'noRoute' | 'earnsLess';
}

export interface LoopPlan<P extends LegPlan> {
  legs: LoopLeg<P>[];
  profit: number;
  jumps: number | null;
  iskPerJump: number | null;
  skipped: SkippedHub[];
  alternative?: LoopSummary;
}

export type LoopSummary = Pick<LoopPlan<LegPlan>, 'profit' | 'jumps' | 'iskPerJump'>;

function orders<T>(items: readonly T[], minLength: number): T[][] {
  const shorter = items.flatMap((item, index) =>
    orders([...items.slice(0, index), ...items.slice(index + 1)], minLength - 1).map((rest) => [
      item,
      ...rest,
    ])
  );
  return minLength <= 0 ? [[], ...shorter] : shorter;
}

function ranksAbove<P extends LegPlan>(a: LoopPlan<P>, b: LoopPlan<P>): boolean {
  const rateA = a.iskPerJump ?? -Infinity;
  const rateB = b.iskPerJump ?? -Infinity;
  return rateA !== rateB ? rateA > rateB : a.profit > b.profit;
}

const REFINED_ORDERS = 3;

export const loopPath = <P extends LegPlan>(loop: LoopPlan<P>): string[] =>
  loop.legs.length === 0 ? [] : [loop.legs[0]!.from, ...loop.legs.map((leg) => leg.to)];

export function loopOf<P extends LegPlan>(
  path: readonly string[],
  jumps: LoopInput<P>['jumps'],
  plans: readonly (P | null)[]
): LoopPlan<P> {
  const legs = path.slice(1).map((to, i) => ({
    from: path[i]!,
    to,
    jumps: jumps(path[i]!, to),
    plan: plans[i] ?? null,
  }));
  const profit = legs.reduce((sum, leg) => sum + (leg.plan?.profit ?? 0), 0);
  const total = legs.some((leg) => leg.jumps === null)
    ? null
    : legs.reduce((sum, leg) => sum + leg.jumps!, 0);
  return {
    legs,
    profit,
    jumps: total,
    iskPerJump: total === null || total === 0 ? null : profit / total,
    skipped: [],
  };
}

export function planLoop<P extends LegPlan>(input: LoopInput<P>): LoopPlan<P> | null {
  const { hubs, start, budget, jumps, planLeg, refine } = input;
  const orderSlots = input.orderSlots ?? null;
  if (hubs.length < 2) return null;
  const startIsHub = hubs.includes(start);
  const rest = startIsHub ? hubs.filter((hub) => hub !== start) : hubs;
  const planned = new Map<string, P>();
  const cachedLeg = (from: string, to: string, left: number | null, slots: number | null): P => {
    const key = `${from}>${to}>${left}>${slots}`;
    let plan = planned.get(key);
    if (!plan) {
      plan = planLeg(from, to, left, slots);
      planned.set(key, plan);
    }
    return plan;
  };
  const legPlan = (from: string, to: string, left: number | null, slots: number | null): P => {
    const free = cachedLeg(from, to, null, null);
    const fits =
      (left === null || free.cost <= left) && (slots === null || (free.orders ?? 0) <= slots);
    return fits ? free : cachedLeg(from, to, left, slots);
  };

  const ranked = orders(rest, startIsHub ? 1 : 2).map((order) => {
    const path = [start, ...order, start];
    let left = budget;
    let slots = orderSlots;
    const plans = path.slice(1).map((to, i) => {
      const from = path[i]!;
      if (!hubs.includes(from) || !hubs.includes(to)) return null;
      const plan = legPlan(from, to, left, slots);
      if (left !== null) left = Math.max(0, left - plan.cost);
      if (slots !== null) slots = Math.max(0, slots - (plan.orders ?? 0));
      return plan;
    });
    return {
      path,
      hubCount: order.length + (startIsHub ? 1 : 0),
      loop: loopOf(path, jumps, plans),
    };
  });
  ranked.sort((a, b) => (ranksAbove(a.loop, b.loop) ? -1 : ranksAbove(b.loop, a.loop) ? 1 : 0));
  const routed = ranked.filter((e) => e.loop.jumps !== null);
  const most = Math.max(0, ...routed.map((e) => e.hubCount));
  const widest = routed.filter((e) => e.hubCount === most);
  if (refine) {
    const topOf = (entries: typeof ranked) =>
      entries.filter((e) => e.hubCount >= 3).slice(0, REFINED_ORDERS);
    for (const entry of new Set([...topOf(ranked), ...topOf(widest)])) {
      const carried = loopOf(entry.path, jumps, refine(entry.path));
      if (carried.profit > entry.loop.profit) entry.loop = carried;
    }
  }
  const bestOf = (entries: typeof ranked) =>
    entries.reduce<LoopPlan<P> | null>(
      (top, { loop }) => (top === null || ranksAbove(loop, top) ? loop : top),
      null
    );
  const top = bestOf(ranked);
  if (!top) return null;
  const all = bestOf(widest) ?? top;
  const [best, other] = input.visitAll ? [all, top] : [top, all];
  const visited = new Set(best.legs.map((leg) => leg.from));
  const skipped = hubs
    .filter((hub) => !visited.has(hub))
    .map((hub): SkippedHub => {
      const reachable = (input.visitAll ? widest : routed).some((e) => e.path.includes(hub));
      return { hub, reason: reachable ? 'earnsLess' : 'noRoute' };
    });
  const alternative =
    other === best
      ? {}
      : { alternative: { profit: other.profit, jumps: other.jumps, iskPerJump: other.iskPerJump } };
  return { ...best, skipped, ...alternative };
}
