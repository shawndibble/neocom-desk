import type { ResolvedMaterial, ResolvedSubBuild } from '@/engine/industry/materialResolution';

export function bought(typeID: number, quantity: number, unitPrice = 10): ResolvedMaterial {
  return {
    typeID,
    baseQuantity: quantity,
    quantity,
    ownedQuantity: 0,
    remainingQuantity: quantity,
    unitPrice,
    lineCost: quantity * unitPrice,
    unpriced: false,
  };
}

export function blueprint(typeID: number): ResolvedMaterial {
  return { ...bought(typeID, 1, 100), acquisitionTier: { me: 10, te: 20 } };
}

export function built(
  typeID: number,
  quantity: number,
  inputs: ResolvedMaterial[],
  seconds = 3600
): ResolvedMaterial {
  const sub: ResolvedSubBuild = {
    typeID,
    runs: quantity,
    outputPerRun: 1,
    jobRuns: [quantity],
    unitsMade: quantity,
    needed: quantity,
    spare: 0,
    me: 0,
    seconds,
    inputs,
    jobFee: { total: 0 } as ResolvedSubBuild['jobFee'],
    materialCost: 0,
    totalFees: 0,
    totalCost: quantity * 50,
    unitCost: 50,
  };
  return {
    ...bought(typeID, quantity, 0),
    lineCost: quantity * 50,
    unitPrice: null,
    subBuild: sub,
  };
}

export const FIBER = 1;
export const POLYMER = 2;
export const SEAL = 3;
export const UNIT = 4;
export const ACID = 5;
export const GAS = 6;
export const ORE = 7;
export const BP = 8;

export function sample(): ResolvedMaterial[] {
  return [
    built(SEAL, 2, [built(FIBER, 5, [bought(GAS, 5)]), bought(ORE, 4), blueprint(BP)]),
    built(UNIT, 3, [built(FIBER, 7, [bought(GAS, 7)]), bought(ORE, 6)]),
    bought(ORE, 9),
    built(ACID, 1, [bought(GAS, 1)]),
  ];
}
