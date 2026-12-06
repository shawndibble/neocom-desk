export const HOME = 'home';

export interface LegPlan {
  profit: number;
  cost: number;
}

export interface LoopInput<P extends LegPlan> {
  hubs: readonly string[];
  start: string;
  budget: number | null;
  jumps: (from: string, to: string) => number | null;
  planLeg: (from: string, to: string, budgetLeft: number | null) => P;
}

export interface LoopLeg<P extends LegPlan> {
  from: string;
  to: string;
  jumps: number | null;
  plan: P | null;
}

export interface LoopPlan<P extends LegPlan> {
  legs: LoopLeg<P>[];
  profit: number;
  jumps: number | null;
  iskPerJump: number | null;
}

function orders<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, index) =>
    orders([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest])
  );
}

function ranksAbove<P extends LegPlan>(a: LoopPlan<P>, b: LoopPlan<P>): boolean {
  const rateA = a.iskPerJump ?? -Infinity;
  const rateB = b.iskPerJump ?? -Infinity;
  return rateA !== rateB ? rateA > rateB : a.profit > b.profit;
}

export function planLoop<P extends LegPlan>(input: LoopInput<P>): LoopPlan<P> | null {
  const { hubs, start, budget, jumps, planLeg } = input;
  if (hubs.length < 2) return null;
  const startIsHub = hubs.includes(start);
  const rest = startIsHub ? hubs.filter((hub) => hub !== start) : hubs;
  const unbudgeted = new Map<string, P>();
  const legPlan = (from: string, to: string, left: number | null): P => {
    const key = `${from}>${to}`;
    let free = unbudgeted.get(key);
    if (!free) {
      free = planLeg(from, to, null);
      unbudgeted.set(key, free);
    }
    return left === null || free.cost <= left ? free : planLeg(from, to, left);
  };

  let best: LoopPlan<P> | null = null;
  for (const order of orders(rest)) {
    const path = [start, ...order, start];
    let left = budget;
    let profit = 0;
    let total: number | null = 0;
    const legs: LoopLeg<P>[] = [];
    for (let i = 1; i < path.length; i += 1) {
      const from = path[i - 1]!;
      const to = path[i]!;
      const legJumps = jumps(from, to);
      const carries = hubs.includes(from) && hubs.includes(to);
      const plan = carries ? legPlan(from, to, left) : null;
      if (plan) {
        profit += plan.profit;
        if (left !== null) left = Math.max(0, left - plan.cost);
      }
      total = total === null || legJumps === null ? null : total + legJumps;
      legs.push({ from, to, jumps: legJumps, plan });
    }
    const candidate: LoopPlan<P> = {
      legs,
      profit,
      jumps: total,
      iskPerJump: total === null || total === 0 ? null : profit / total,
    };
    if (best === null || ranksAbove(candidate, best)) best = candidate;
  }
  return best;
}
