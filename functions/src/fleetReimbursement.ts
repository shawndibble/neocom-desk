import { priceSrpClaim, type SrpHullRule } from './srpPricing.js';

export const REIMBURSEMENT_LIMITS = {
  name: 60,
  overrides: 50,
  overrideName: 100,
  ruleSets: 20,
  windowDays: 30,
  isk: 10_000_000_000_000,
  reason: 500,
  claimsPerOp: 500,
  claimsPerPilot: 10,
} as const;

export type ReimbursementOverrideKind = 'percent' | 'fixed' | 'not-covered';

export interface ReimbursementOverride {
  scope: 'hull' | 'class';
  id: number;
  name: string;
  kind: ReimbursementOverrideKind;
  value: number;
}

export interface ReimbursementTerms {
  name: string;
  percentage: number;
  maxIsk: number | null;
  windowDays: number;
  overrides: ReimbursementOverride[];
}

export type LossClaimState = 'pending' | 'approved' | 'rejected' | 'paid';

export interface LossClaim {
  characterId: number;
  name: string;
  killmailId: number;
  killmailHash: string;
  killedAt: number;
  shipTypeId: number;
  classId: number;
  valueIsk: number | null;
  filedAt: number;
  state: LossClaimState;
  amountIsk: number | null;
  reason: string | null;
  decidedAt: number | null;
  paidAt: number | null;
}

export type LossDecision =
  | { kind: 'approve'; amountIsk: number }
  | { kind: 'reject'; reason: string }
  | { kind: 'paid'; paid: boolean };

export type LossSuggestion =
  { kind: 'amount'; isk: number; capped: boolean } | { kind: 'not-covered' } | { kind: 'no-value' };

function engineRule(override: ReimbursementOverride): SrpHullRule {
  if (override.kind === 'not-covered') return { mode: 'not-covered' };
  return { mode: 'pay', fixedIsk: override.kind === 'fixed' ? override.value : null };
}

export function suggestLossAmount(
  terms: ReimbursementTerms,
  loss: { shipTypeId: number; classId: number; valueIsk: number | null }
): LossSuggestion {
  const match =
    terms.overrides.find((o) => o.scope === 'hull' && o.id === loss.shipTypeId) ??
    terms.overrides.find((o) => o.scope === 'class' && o.id === loss.classId);
  const rules = match ? { [match.id]: engineRule(match) } : {};
  const priced = priceSrpClaim({
    hullTypeId: loss.shipTypeId,
    classId: loss.classId,
    hullRules: match?.scope === 'hull' ? rules : {},
    classRules: match?.scope === 'class' ? rules : {},
    killmailValue: loss.valueIsk,
    appraisalValue: null,
    killmailPercent: match?.kind === 'percent' ? match.value : terms.percentage,
  });
  if (priced.kind === 'refused') return { kind: 'not-covered' };
  if (priced.kind !== 'amount') return { kind: 'no-value' };
  const capped = terms.maxIsk !== null && priced.isk > terms.maxIsk;
  return { kind: 'amount', isk: capped ? terms.maxIsk! : priced.isk, capped };
}

export function decideLossClaim(
  claim: LossClaim,
  decision: LossDecision,
  now: number
): LossClaim | null {
  if (decision.kind === 'paid') {
    if (claim.state !== (decision.paid ? 'approved' : 'paid')) return null;
    return {
      ...claim,
      state: decision.paid ? 'paid' : 'approved',
      paidAt: decision.paid ? now : null,
    };
  }
  if (claim.state === 'paid') return null;
  return decision.kind === 'approve'
    ? { ...claim, state: 'approved', amountIsk: decision.amountIsk, reason: null, decidedAt: now }
    : { ...claim, state: 'rejected', amountIsk: null, reason: decision.reason, decidedAt: now };
}
