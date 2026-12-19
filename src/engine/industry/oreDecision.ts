import { reprocessingValue, reprocessingYield, type ReprocessingMaterial } from './reprocessing';
import { netOfReprocessingTax } from './refiningSetup';

export interface OreStack {
  typeId: number;
  units: number;
  portionSize: number;
  materials: readonly ReprocessingMaterial[];
  efficiency: number;
  rawUnitPrice: number;
}

export interface OreAllocation {
  typeId: number;
  batchesUsed: number;
  unitsUsed: number;
  unitsNotUsed: number;
  credited: Record<number, number>;
}

export interface OreAllocationResult {
  ores: OreAllocation[];
  covered: Record<number, number>;
}

export function allocateOreToNeeds(
  needs: Readonly<Record<number, number>>,
  stacks: readonly OreStack[]
): OreAllocationResult {
  const remaining: Record<number, number> = {};
  for (const [id, qty] of Object.entries(needs)) if (qty > 0) remaining[Number(id)] = qty;

  const perBatch = (stack: OreStack) =>
    reprocessingYield({
      portionSize: stack.portionSize,
      materials: stack.materials,
      units: stack.portionSize,
      efficiency: stack.efficiency,
    }).outputs.filter((o) => (needs[o.typeId] ?? 0) > 0);

  const cost = (stack: OreStack) => {
    const mineral = perBatch(stack).reduce((sum, o) => sum + o.quantity, 0);
    return mineral > 0 ? (stack.rawUnitPrice * stack.portionSize) / mineral : Infinity;
  };

  const order = stacks
    .map((stack, index) => ({ stack, index, cost: cost(stack) }))
    .sort((a, b) => a.cost - b.cost || a.index - b.index);

  const yieldOf = (stack: OreStack, batches: number) =>
    reprocessingYield({
      portionSize: stack.portionSize,
      materials: stack.materials,
      units: batches * stack.portionSize,
      efficiency: stack.efficiency,
    }).outputs.filter((o) => (needs[o.typeId] ?? 0) > 0);

  const batchesOf = stacks.map(() => 0);
  for (const { stack, index } of order) {
    const available = stack.portionSize > 0 ? Math.floor(stack.units / stack.portionSize) : 0;
    let wanted = 0;
    for (const o of perBatch(stack)) {
      const left = remaining[o.typeId] ?? 0;
      if (left > 0) wanted = Math.max(wanted, Math.ceil(left / o.quantity));
    }
    batchesOf[index] = Math.min(available, wanted);
    for (const o of yieldOf(stack, batchesOf[index])) {
      const left = remaining[o.typeId] ?? 0;
      remaining[o.typeId] = Math.max(0, left - o.quantity);
    }
  }

  const totals = (counts: readonly number[]) => {
    const got: Record<number, number> = {};
    stacks.forEach((stack, i) => {
      for (const o of yieldOf(stack, counts[i]!)) got[o.typeId] = (got[o.typeId] ?? 0) + o.quantity;
    });
    return got;
  };
  const reach = totals(batchesOf);
  for (const [id, need] of Object.entries(needs)) {
    reach[Number(id)] = Math.min(need, reach[Number(id)] ?? 0);
  }
  const stillReaches = (counts: readonly number[]) => {
    const got = totals(counts);
    return Object.entries(reach).every(([id, qty]) => (got[Number(id)] ?? 0) >= qty);
  };
  for (const { index } of [...order].reverse()) {
    let lo = 0;
    let hi = batchesOf[index]!;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (stillReaches(batchesOf.with(index, mid))) hi = mid;
      else lo = mid + 1;
    }
    batchesOf[index] = lo;
  }

  const uncredited: Record<number, number> = { ...reach };
  const covered: Record<number, number> = {};
  const byIndex = new Map<number, OreAllocation>();
  for (const { stack, index } of order) {
    const batches = batchesOf[index]!;
    const unitsUsed = batches * Math.max(0, stack.portionSize);
    const credited: Record<number, number> = {};
    for (const o of yieldOf(stack, batches)) {
      const credit = Math.min(uncredited[o.typeId] ?? 0, o.quantity);
      if (credit <= 0) continue;
      uncredited[o.typeId] -= credit;
      credited[o.typeId] = credit;
      covered[o.typeId] = (covered[o.typeId] ?? 0) + credit;
    }
    byIndex.set(index, {
      typeId: stack.typeId,
      batchesUsed: batches,
      unitsUsed,
      unitsNotUsed: stack.units - unitsUsed,
      credited,
    });
  }
  return { ores: stacks.map((_, i) => byIndex.get(i)!), covered };
}

export interface MineralCoverage {
  typeId: number;
  need: number;
  covered: number;
  percent: number;
}

export function planCoverage(
  needs: Readonly<Record<number, number>>,
  covered: Readonly<Record<number, number>>
): MineralCoverage[] {
  return Object.entries(needs)
    .filter(([, need]) => need > 0)
    .map(([id, need]) => {
      const c = Math.min(need, covered[Number(id)] ?? 0);
      return { typeId: Number(id), need, covered: c, percent: Math.round((c / need) * 100) };
    });
}

export interface OreExitValues {
  sellRaw: number;
  refineThenSell: number;
  outputs: ReprocessingMaterial[];
  unitsLeftOver: number;
  pricedAll: boolean;
}

export function valueOreExits(input: {
  stack: Pick<OreStack, 'units' | 'portionSize' | 'materials' | 'efficiency' | 'rawUnitPrice'>;
  mineralPrices: Readonly<Record<number, number>>;
  salesTaxPct: number;
  reprocessingTaxRate?: number;
}): OreExitValues {
  const { stack, mineralPrices, salesTaxPct, reprocessingTaxRate = 0 } = input;
  const net = 1 - salesTaxPct / 100;
  const y = reprocessingYield(stack);
  const refined = reprocessingValue(y.outputs, mineralPrices);
  return {
    sellRaw: Math.max(0, stack.rawUnitPrice) * stack.units * net,
    refineThenSell: netOfReprocessingTax(refined.total, reprocessingTaxRate) * net,
    outputs: y.outputs,
    unitsLeftOver: y.unitsLeftOver,
    pricedAll: refined.pricedAll && stack.rawUnitPrice > 0,
  };
}
