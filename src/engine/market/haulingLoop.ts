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
  if (a.iskPerJump !== null && b.iskPerJump === null) return true;
  if (a.iskPerJump === null && b.iskPerJump !== null) return false;
  if (a.iskPerJump !== null && b.iskPerJump !== null && a.iskPerJump !== b.iskPerJump)
    return a.iskPerJump > b.iskPerJump;
  return a.profit > b.profit;
}

export function planLoop<P extends LegPlan>(input: LoopInput<P>): LoopPlan<P> | null {
  const { hubs, start, budget, jumps, planLeg } = input;
  if (hubs.length < 2) return null;
  const startIsHub = hubs.includes(start);
  const rest = startIsHub ? hubs.filter((hub) => hub !== start) : hubs;
  const sharedLegs = new Map<string, P>();
  const legPlan = (from: string, to: string, left: number | null): P => {
    if (budget !== null) return planLeg(from, to, left);
    const key = `${from}>${to}`;
    let plan = sharedLegs.get(key);
    if (!plan) {
      plan = planLeg(from, to, null);
      sharedLegs.set(key, plan);
    }
    return plan;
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
