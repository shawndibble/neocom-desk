import { priceSrpClaim, type SrpHullRule } from '@/engine/srpPricing';
import type { HullRule, SrpSettings } from '@/features/corp/srpTypes';

export interface PreviewLoss {
  hullTypeId: number;
  classId: number;
  value: number | null;
}

export interface ScenarioCost {
  isk: number;
  covered: number;
}

export interface CurrentCost extends ScenarioCost {
  officer: number;
}

export interface CostPreview {
  lossCount: number;
  current: CurrentCost;
  everyShip: ScenarioCost | null;
  doctrineOnly: ScenarioCost | null;
  perMonth: (isk: number) => number;
}

export const EXCLUDED_CLASS_IDS: ReadonlySet<number> = new Set([29, 31]);
const MONTH_DAYS = 30;

type PreviewSettings = Pick<SrpSettings, 'killmailPct' | 'appraisalPct' | 'hullRules'>;

function engineRule(rule: HullRule): SrpHullRule {
  switch (rule.kind) {
    case 'pay-fixed':
      return { mode: 'pay', fixedIsk: rule.iskAmount };
    case 'pay-percent':
      return { mode: 'pay' };
    case 'not-covered':
      return { mode: 'not-covered' };
    case 'officer-decides':
      return { mode: 'officer' };
  }
}

export function previewSrpCost(
  losses: readonly PreviewLoss[],
  opts: { settings: PreviewSettings; doctrineHullIds: ReadonlySet<number>; windowDays: number }
): CostPreview {
  const { settings, doctrineHullIds, windowDays } = opts;
  const counted = losses.filter((l) => !EXCLUDED_CLASS_IDS.has(l.classId));
  const hullRules: Record<number, SrpHullRule> = {};
  const classRules: Record<number, SrpHullRule> = {};
  for (const rule of settings.hullRules) {
    (rule.scope === 'hull' ? hullRules : classRules)[rule.id] = engineRule(rule);
  }
  const current: CurrentCost = { isk: 0, covered: 0, officer: 0 };
  for (const l of counted) {
    const priced = priceSrpClaim({
      hullTypeId: l.hullTypeId,
      classId: l.classId,
      hullRules,
      classRules,
      killmailValue: l.value,
      appraisalValue: null,
      killmailPercent: settings.killmailPct,
      appraisalPercent: settings.appraisalPct,
    });
    if (priced.kind === 'amount') {
      current.isk += priced.isk;
      current.covered += 1;
    } else if (priced.kind === 'officer') {
      current.officer += 1;
    }
  }
  const pct = settings.killmailPct;
  const percentCost = (keep: (l: PreviewLoss) => boolean): ScenarioCost | null => {
    if (pct === null) return null;
    const cost: ScenarioCost = { isk: 0, covered: 0 };
    for (const l of counted) {
      if (!keep(l) || l.value === null || l.value < 1) continue;
      cost.isk += Math.floor((l.value * pct) / 100);
      cost.covered += 1;
    }
    return cost;
  };
  return {
    lossCount: counted.length,
    current,
    everyShip: percentCost(() => true),
    doctrineOnly: percentCost((l) => doctrineHullIds.has(l.hullTypeId)),
    perMonth: (isk) => Math.round((isk * MONTH_DAYS) / windowDays),
  };
}
