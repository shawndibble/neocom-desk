import { salesTax } from '@/engine/industry/fees';
import { rowFigures } from './appraisalRowFigures';
import { tradesOnFewDays, type ItemSales } from './haulingMarket';
import {
  appraisalUndercut,
  brokerFeeFor,
  instantNetOf,
  listNetOf,
  type Appraisal,
  type AppraisalItem,
  type AppraisalNetFees,
  type AppraisalRow,
  type RefineBasis,
} from './appraisal';
import { turnInReward, type TurnInOffer, type TurnInReward } from './turnIn';

export const SLOW_SELL_DAYS = 7;

export interface MinListGain {
  unit: 'isk' | 'pct';
  value: number;
}

export interface AppraisalSellPlanOptions {
  refineBasis: RefineBasis;
  fees: AppraisalNetFees;
  pricePercent: number;
  turnIn?: AppraisalTurnInLookup | null;
  freeSlots?: number | null;
  minGain?: MinListGain;
  clearOut?: boolean;
  sales?: ((typeId: number) => ItemSales | null) | null;
}

export type SellPlanReason =
  'listed' | 'listLess' | 'belowMin' | 'noSlot' | 'noSellOrders' | 'noRoomAboveBuy' | 'turnIn';

export interface SellPlanFigure {
  net: number;
  gain: number | null;
  reason: SellPlanReason;
}

export type SlowReason = 'fewDays' | 'volume';

export type SellRoute = 'refine' | 'list' | 'sellNow' | 'turnIn' | 'wait';

export interface AppraisalSellGroups extends Record<SellRoute, AppraisalItem[]> {
  slow: ReadonlyMap<AppraisalItem, SlowReason>;
  cleared: ReadonlySet<AppraisalItem>;
  figures: ReadonlyMap<AppraisalItem, SellPlanFigure>;
}

export interface AppraisalTurnInLookup<O extends TurnInOffer = TurnInOffer> {
  offerFor: (typeId: number) => O | null;
  contributedTo?: (objectiveId: string) => number | null;
}

export interface AppraisalRowTurnIn<O extends TurnInOffer = TurnInOffer> {
  offer: O;
  reward: TurnInReward;
  sellNow: number;
  over: number;
  beats: boolean;
}

export function appraisalRowTurnIn<O extends TurnInOffer>(
  row: AppraisalRow,
  refineBasis: RefineBasis,
  lookup: AppraisalTurnInLookup<O>
): AppraisalRowTurnIn<O> | null {
  const offer = lookup.offerFor(row.typeId);
  if (offer === null) return null;
  const reward = turnInReward(offer, row.quantity, lookup.contributedTo?.(offer.objectiveId) ?? 0);
  if (reward.quantity === 0 || reward.total <= 0) return null;
  const sold = Math.min(reward.quantity, row.buyWalk?.filled ?? reward.quantity);
  const sellNow = row.buyEach === null ? 0 : row.buyEach * sold;
  const { verdict, withLeftover } = rowFigures(row, refineBasis, null).refine;
  const beatsRefine = verdict !== 'refine' || reward.total > (withLeftover ?? 0);
  return {
    offer,
    reward,
    sellNow,
    over: reward.total - sellNow,
    beats: reward.total > sellNow && beatsRefine,
  };
}

type Fallback = { route: 'refine' | 'sellNow'; net: number } | null;

interface ListCandidate {
  index: number;
  item: AppraisalItem;
  list: number;
  fallback: Fallback;
  gain: number;
  slow: SlowReason | null;
}

function refineNetOf(row: AppraisalRow, options: AppraisalSellPlanOptions): number | null {
  const { withLeftover } = rowFigures(row, options.refineBasis, null).refine;
  if (withLeftover === undefined) return null;
  const { accountingLevel, standing } = options.fees;
  const broker = options.refineBasis === 'buy' ? 0 : brokerFeeFor(withLeftover, options.fees);
  return (
    withLeftover - salesTax(withLeftover, accountingLevel, standing.feeDiscountFactor) - broker
  );
}

function fallbackOf(instant: number | null, refine: number | null): Fallback {
  if (refine !== null && refine > (instant ?? -Infinity)) return { route: 'refine', net: refine };
  return instant === null ? null : { route: 'sellNow', net: instant };
}

function clearsMinGain(gain: number, fallback: Fallback, minGain: MinListGain | undefined) {
  if (minGain === undefined || fallback === null) return true;
  if (minGain.unit === 'isk') return gain >= minGain.value;
  return fallback.net <= 0 || (gain / fallback.net) * 100 >= minGain.value;
}

export function daysToClear(quantity: number, perDay: number): number | null {
  return perDay > 0 ? Math.ceil(quantity / perDay) : null;
}

function slowReason(
  item: AppraisalItem,
  sales: AppraisalSellPlanOptions['sales']
): SlowReason | null {
  const sold = sales?.(item.typeId) ?? null;
  if (sold === null) return null;
  if (tradesOnFewDays(sold)) return 'fewDays';
  return item.quantity > sold.perDay * SLOW_SELL_DAYS ? 'volume' : null;
}

export function appraisalSellGroups(
  appraisal: Pick<Appraisal, 'rows' | 'items'>,
  options: AppraisalSellPlanOptions
): AppraisalSellGroups {
  const { refineBasis, fees, pricePercent, turnIn, freeSlots = null, clearOut = false } = options;
  const routes: (SellRoute | null)[] = [];
  const cleared = new Set<AppraisalItem>();
  const figures = new Map<AppraisalItem, SellPlanFigure>();
  const candidates: ListCandidate[] = [];
  const slow = new Map<AppraisalItem, SlowReason>();

  appraisal.items.forEach((item, index) => {
    const row = appraisal.rows[index];
    routes.push(null);
    const refine = row === undefined ? null : refineNetOf(row, options);
    const fallback = fallbackOf(instantNetOf(item, fees, pricePercent), refine);
    const undercut = appraisalUndercut(item);
    const list = undercut?.atOrBelowBuy === false ? listNetOf(item, fees, pricePercent) : null;
    const reward = row && turnIn ? appraisalRowTurnIn(row, refineBasis, turnIn)?.reward : undefined;
    if (reward && reward.total > Math.max(list ?? 0, fallback?.net ?? 0)) {
      routes[index] = 'turnIn';
      figures.set(item, { net: reward.total, gain: null, reason: 'turnIn' });
      return;
    }
    if (list !== null && list > (fallback?.net ?? -Infinity)) {
      const gain = list - (fallback?.net ?? 0);
      if (clearsMinGain(gain, fallback, options.minGain)) {
        const itemSlow = slowReason(item, options.sales);
        if (itemSlow) slow.set(item, itemSlow);
        candidates.push({ index, item, list, fallback, gain, slow: itemSlow });
        return;
      }
    }
    if (fallback === null) return;
    routes[index] = fallback.route;
    if (list === null) {
      const reason = undercut === null ? 'noSellOrders' : 'noRoomAboveBuy';
      figures.set(item, { net: fallback.net, gain: null, reason });
    } else {
      const gain = list - fallback.net;
      figures.set(item, { net: fallback.net, gain, reason: gain > 0 ? 'belowMin' : 'listLess' });
    }
  });

  const ranked = [...candidates].sort(
    (a, b) => Number(a.slow !== null) - Number(b.slow !== null) || b.gain - a.gain
  );
  ranked.forEach((candidate, rank) => {
    const { index, item, fallback } = candidate;
    if (freeSlots === null || rank < freeSlots) {
      routes[index] = 'list';
      figures.set(item, { net: candidate.list, gain: candidate.gain, reason: 'listed' });
    } else if (clearOut && fallback !== null) {
      routes[index] = fallback.route;
      cleared.add(item);
      figures.set(item, { net: fallback.net, gain: candidate.gain, reason: 'noSlot' });
    } else {
      routes[index] = 'wait';
      figures.set(item, { net: candidate.list, gain: candidate.gain, reason: 'listed' });
    }
  });

  const groups: AppraisalSellGroups = {
    sellNow: [],
    list: [],
    refine: [],
    turnIn: [],
    wait: [],
    slow,
    cleared,
    figures,
  };
  appraisal.items.forEach((item, index) => {
    const route = routes[index];
    if (route) groups[route].push(item);
  });
  return groups;
}
