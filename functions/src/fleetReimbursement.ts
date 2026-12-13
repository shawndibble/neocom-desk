import { endedAtOf, inTrackingGap, type Attendance, type FleetClock } from './fleetModel.js';
import { priceSrpClaim, type SrpHullRule } from './srpPricing.js';
import { DAY_MS, MINUTE_MS } from './timeConstants.js';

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

export type ReimbursementOverrideKind = 'percent' | 'fixed' | 'officer' | 'not-covered';

export interface ReimbursementOverride {
  scope: 'hull' | 'class';
  id: number;
  name: string;
  kind: ReimbursementOverrideKind;
  value: number;
}

export type DoctrinePolicy = { kind: 'only' } | { kind: 'percent'; percent: number };

export interface ReimbursementTerms {
  name: string;
  percentage: number | null;
  appraisalPct?: number | null;
  maxIsk: number | null;
  windowDays: number;
  overrides: ReimbursementOverride[];
  doctrine?: DoctrinePolicy | null;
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
  appraisalIsk?: number | null;
  addedByCreator?: boolean;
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
  | { kind: 'amount'; isk: number; capped: boolean }
  | { kind: 'decide'; isk: number | null }
  | { kind: 'not-covered'; offDoctrine?: boolean }
  | { kind: 'no-value' }
  | { kind: 'checking' };

export interface PricedLoss {
  shipTypeId: number;
  classId: number;
  valueIsk: number | null;
  appraisalIsk?: number | null;
}

const overrideFor = (terms: ReimbursementTerms, loss: PricedLoss) =>
  terms.overrides.find((o) => o.scope === 'hull' && o.id === loss.shipTypeId) ??
  terms.overrides.find((o) => o.scope === 'class' && o.id === loss.classId);

function engineRule(override: ReimbursementOverride): SrpHullRule {
  if (override.kind === 'not-covered') return { mode: 'not-covered' };
  if (override.kind === 'officer') return { mode: 'officer' };
  return { mode: 'pay', fixedIsk: override.kind === 'fixed' ? override.value : null };
}

export function needsDoctrine(terms: ReimbursementTerms, loss: PricedLoss): boolean {
  if (!terms.doctrine) return false;
  const match = overrideFor(terms, loss);
  if (match?.kind === 'not-covered') return false;
  if (terms.doctrine.kind === 'only') return true;
  return !match || (match.kind === 'percent' && match.value === 0);
}

export function suggestLossAmount(
  terms: ReimbursementTerms,
  loss: PricedLoss,
  onDoctrine: boolean | null = null
): LossSuggestion {
  const match = overrideFor(terms, loss);
  if (match?.kind === 'not-covered') return { kind: 'not-covered' };
  if (needsDoctrine(terms, loss)) {
    if (onDoctrine === null) return { kind: 'checking' };
    if (terms.doctrine!.kind === 'only' && !onDoctrine) {
      return { kind: 'not-covered', offDoctrine: true };
    }
  }
  const own = match?.kind === 'percent' && match.value > 0 ? match.value : null;
  const doctrinePct =
    onDoctrine && terms.doctrine?.kind === 'percent' ? terms.doctrine.percent : null;
  const percent = own ?? doctrinePct;
  const rules = match ? { [match.id]: engineRule(match) } : {};
  const priced = priceSrpClaim({
    hullTypeId: loss.shipTypeId,
    classId: loss.classId,
    hullRules: match?.scope === 'hull' ? rules : {},
    classRules: match?.scope === 'class' ? rules : {},
    killmailValue: loss.valueIsk,
    appraisalValue: loss.appraisalIsk,
    killmailPercent: percent ?? terms.percentage,
    appraisalPercent: percent ?? terms.appraisalPct,
  });
  const cap = (isk: number) => Math.min(isk, terms.maxIsk ?? isk);
  if (priced.kind === 'refused') return { kind: 'not-covered' };
  if (match?.kind === 'officer') {
    const hint = priced.kind === 'officer' ? priced.suggested?.isk : undefined;
    return { kind: 'decide', isk: hint === undefined ? null : cap(hint) };
  }
  if (priced.kind !== 'amount') return { kind: 'no-value' };
  return { kind: 'amount', isk: cap(priced.isk), capped: cap(priced.isk) < priced.isk };
}

export const CLAIM_SLACK_MS = 5 * MINUTE_MS;

export interface ClaimableOp extends FleetClock {
  attendance:
    | (Pick<Attendance, 'lastReadAt' | 'gaps'> & {
        pilots: readonly { characterId: number; spans: readonly unknown[] }[];
      })
    | null;
}

export type ClaimRefusal = 'not-seen' | 'outside-op' | 'outside-window';

export const pilotSeen = (attendance: ClaimableOp['attendance'], characterId: number): boolean =>
  attendance?.pilots.some((p) => p.characterId === characterId && p.spans.length > 0) ?? false;

const claimEnd = (op: ClaimableOp, now: number) =>
  endedAtOf(op, op.attendance?.lastReadAt ?? null, now);

export function duringOp(op: ClaimableOp, at: number, now: number): boolean {
  if (op.startedAt === null) return false;
  if (inTrackingGap(op, at, now)) return true;
  return at >= op.startedAt - CLAIM_SLACK_MS && at <= (claimEnd(op, now) ?? now) + CLAIM_SLACK_MS;
}

export function claimRefusal(
  op: ClaimableOp,
  terms: Pick<ReimbursementTerms, 'windowDays'>,
  loss: { characterId: number; killedAt: number },
  now: number
): ClaimRefusal | null {
  if (!pilotSeen(op.attendance, loss.characterId) && !inTrackingGap(op, loss.killedAt, now)) {
    return 'not-seen';
  }
  if (!duringOp(op, loss.killedAt, now)) return 'outside-op';
  return now - loss.killedAt > terms.windowDays * DAY_MS ? 'outside-window' : null;
}

export function claimWindowClosed(op: ClaimableOp, windowDays: number, now: number): boolean {
  const end = claimEnd(op, now);
  return end !== null && now > end + CLAIM_SLACK_MS + windowDays * DAY_MS;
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
