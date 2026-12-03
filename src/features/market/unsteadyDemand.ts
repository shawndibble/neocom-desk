import {
  demandFromAggregate,
  type DemandKind,
  type DemandSummary,
} from '@/engine/market/haulingMarket';
import type { HaulingDemand } from './haulingDemand';

export type UnsteadyDemand = Pick<DemandSummary, 'daysWithTrades'> & {
  demand: Exclude<DemandKind, 'most-days'>;
};

export function unsteadyDemand(
  regionDemand: HaulingDemand | null,
  typeId: number
): UnsteadyDemand | null {
  const aggregate = regionDemand?.types.get(typeId);
  if (!aggregate) return null;
  const summary = demandFromAggregate(aggregate);
  if (summary.demand === 'most-days') return null;
  return { demand: summary.demand, daysWithTrades: summary.daysWithTrades };
}
