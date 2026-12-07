export interface FuelCheckInput {
  units: number;
  unitM3: number | null;
  bayM3: number | null;
  onHand: number | null;
}

export interface FuelCheck {
  needM3: number | null;
  bayFits: boolean | null;
  overflowM3: number;
  short: number | null;
}

export function fuelCheck({ units, unitM3, bayM3, onHand }: FuelCheckInput): FuelCheck {
  const needM3 = unitM3 === null ? null : units * unitM3;
  const bayFits = needM3 === null || bayM3 === null ? null : needM3 <= bayM3;
  const overflowM3 = needM3 !== null && bayM3 !== null ? Math.max(0, needM3 - bayM3) : 0;
  const short = onHand === null ? null : Math.max(0, units - onHand);
  return { needM3, bayFits, overflowM3, short };
}
