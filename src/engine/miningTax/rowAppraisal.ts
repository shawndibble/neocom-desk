import {
  buildAppraisal,
  priceOnBasis,
  refineFromDetail,
  type Appraisal,
  type AppraisalItem,
  type RefineBasis,
} from '@/engine/market/appraisal';
import type { OreLineValuation } from './yieldValuation';

export interface SidePriceSet {
  unitPrices: ReadonlyMap<number, number>;
  materialPrices: Readonly<Record<number, number>>;
}

export function pricesOnBasis(
  basis: RefineBasis,
  buy: SidePriceSet,
  sell: SidePriceSet
): SidePriceSet {
  if (basis === 'buy') return buy;
  if (basis === 'sell') return sell;
  const unitPrices = new Map<number, number>();
  for (const [typeId, buyPrice] of buy.unitPrices) {
    const split = priceOnBasis('split', buyPrice, sell.unitPrices.get(typeId));
    if (split !== null) unitPrices.set(typeId, split);
  }
  const materialPrices: Record<number, number> = {};
  for (const [typeId, buyPrice] of Object.entries(buy.materialPrices)) {
    const split = priceOnBasis('split', buyPrice, sell.materialPrices[Number(typeId)]);
    if (split !== null) materialPrices[Number(typeId)] = split;
  }
  return { unitPrices, materialPrices };
}

export interface MiningRowAppraisalInput {
  lines: readonly Pick<OreLineValuation, 'typeId' | 'quantity' | 'refineDetail'>[];
  typeName: (typeId: number) => string;
  buy: SidePriceSet;
  sell: SidePriceSet;
  taxRate: number;
  pricePercent: number;
}

export function miningRowAppraisal({
  lines,
  typeName,
  buy,
  sell,
  taxRate,
  pricePercent,
}: MiningRowAppraisalInput): Pick<Appraisal, 'rows' | 'items'> {
  const items: AppraisalItem[] = lines.map((line) => ({
    typeId: line.typeId,
    name: typeName(line.typeId),
    quantity: line.quantity,
    buy: buy.unitPrices.get(line.typeId) ?? null,
    sell: sell.unitPrices.get(line.typeId) ?? null,
    ...(line.refineDetail
      ? {
          refine: refineFromDetail(
            line.quantity,
            {
              ...line.refineDetail,
              materialPrices: buy.materialPrices,
              materialSellPrices: sell.materialPrices,
            },
            taxRate
          ),
        }
      : {}),
  }));
  const { rows } = buildAppraisal(items, pricePercent);
  return { rows, items };
}
