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
  officer: number;
}

export interface CostPreview {
  lossCount: number;
  current: ScenarioCost;
  everyShip: ScenarioCost | null;
  doctrineOnly: ScenarioCost;
  perMonth: (isk: number) => number;
}

export const EXCLUDED_CLASS_IDS: ReadonlySet<number> = new Set([29, 31, 237]);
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

function currentCost(
  losses: readonly PreviewLoss[],
  settings: PreviewSettings,
  rules: { hull: Record<number, SrpHullRule>; class: Record<number, SrpHullRule> }
): ScenarioCost {
  const cost: ScenarioCost = { isk: 0, covered: 0, officer: 0 };
  for (const l of losses) {
    const priced = priceSrpClaim({
      hullTypeId: l.hullTypeId,
      classId: l.classId,
      hullRules: rules.hull,
      classRules: rules.class,
      killmailValue: l.value,
      appraisalValue: null,
      killmailPercent: settings.killmailPct,
      appraisalPercent: settings.appraisalPct,
    });
    if (priced.kind === 'amount') {
      cost.isk += priced.isk;
      cost.covered += 1;
    } else if (priced.kind === 'officer') {
      cost.officer += 1;
    }
  }
  return cost;
}

export function previewSrpCost(
  losses: readonly PreviewLoss[],
  opts: { settings: PreviewSettings; doctrineHullIds: ReadonlySet<number>; windowDays: number }
): CostPreview {
  const { settings, doctrineHullIds, windowDays } = opts;
  const counted = losses.filter((l) => !EXCLUDED_CLASS_IDS.has(l.classId));
  const rules = {
    hull: {} as Record<number, SrpHullRule>,
    class: {} as Record<number, SrpHullRule>,
  };
  for (const rule of settings.hullRules) {
    rules[rule.scope][rule.id] = engineRule(rule);
  }
  const pct = settings.killmailPct;
  let everyShip: ScenarioCost | null = null;
  if (pct !== null) {
    everyShip = { isk: 0, covered: 0, officer: 0 };
    for (const l of counted) {
      if (l.value === null || l.value < 1) continue;
      everyShip.isk += Math.floor((l.value * pct) / 100);
      everyShip.covered += 1;
    }
  }
  return {
    lossCount: counted.length,
    current: currentCost(counted, settings, rules),
    everyShip,
    doctrineOnly: currentCost(
      counted.filter((l) => doctrineHullIds.has(l.hullTypeId)),
      settings,
      rules
    ),
    perMonth: (isk) => Math.round((isk * MONTH_DAYS) / windowDays),
  };
}
