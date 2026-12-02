import { demandFromAggregate, type DemandKind } from '@/engine/market/haulingMarket';
import type { HaulingDemand } from './haulingDemand';

export interface UnsteadyDemand {
  demand: Exclude<DemandKind, 'most-days'>;
  daysWithTrades: number;
}

export function unsteadyDemand(
  demand: HaulingDemand | null,
  typeId: number
): UnsteadyDemand | null {
  const aggregate = demand?.types.get(typeId);
  if (!aggregate) return null;
  const summary = demandFromAggregate(aggregate);
  if (summary.demand === 'most-days') return null;
  return { demand: summary.demand, daysWithTrades: summary.daysWithTrades };
}
