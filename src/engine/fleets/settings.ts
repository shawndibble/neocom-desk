import {
  DEFAULT_HOLD_BACK_PCT,
  MAX_HOLD_BACK_PCT,
  type SplitRule,
} from '@/engine/communities/fleetPayouts';
import { REIMBURSEMENT_LIMITS, type ReimbursementTerms } from './reimbursement';

export interface PayoutDefaults {
  rule: SplitRule;
  holdBackPct: number;
  hubId: string | null;
  basis: 'buy' | 'sell';
}

export interface ReimbursementRuleSet extends ReimbursementTerms {
  id: string;
}

export interface ReimbursementSettings {
  sets: ReimbursementRuleSet[];
  lastId: string | null;
}

export const DEFAULT_PAYOUT_DEFAULTS: PayoutDefaults = {
  rule: 'weighted',
  holdBackPct: DEFAULT_HOLD_BACK_PCT,
  hubId: null,
  basis: 'buy',
};

export const DEFAULT_REIMBURSEMENT_SETTINGS: ReimbursementSettings = { sets: [], lastId: null };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isWhole = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

export function parsePayoutDefaults(raw: unknown): PayoutDefaults | null {
  if (!isRecord(raw)) return null;
  const fallback = DEFAULT_PAYOUT_DEFAULTS;
  return {
    rule: raw.rule === 'equal' || raw.rule === 'weighted' ? raw.rule : fallback.rule,
    holdBackPct: isWhole(raw.holdBackPct, 0, MAX_HOLD_BACK_PCT)
      ? raw.holdBackPct
      : fallback.holdBackPct,
    hubId: typeof raw.hubId === 'string' ? raw.hubId : fallback.hubId,
    basis: raw.basis === 'sell' || raw.basis === 'buy' ? raw.basis : fallback.basis,
  };
}

function isRuleSet(raw: unknown): raw is ReimbursementRuleSet {
  return (
    isRecord(raw) &&
    typeof raw.id === 'string' &&
    typeof raw.name === 'string' &&
    isWhole(raw.percentage, 1, 100) &&
    (raw.maxIsk === null || isWhole(raw.maxIsk, 1, REIMBURSEMENT_LIMITS.isk)) &&
    isWhole(raw.windowDays, 1, REIMBURSEMENT_LIMITS.windowDays) &&
    Array.isArray(raw.overrides)
  );
}

export function parseReimbursementSettings(raw: unknown): ReimbursementSettings | null {
  if (!isRecord(raw) || !Array.isArray(raw.sets)) return null;
  const sets = raw.sets.filter(isRuleSet);
  const lastId = sets.some((set) => set.id === raw.lastId) ? (raw.lastId as string) : null;
  return { sets, lastId };
}

export function saveRuleSet(
  held: ReimbursementSettings,
  next: ReimbursementRuleSet
): ReimbursementSettings {
  const known = held.sets.some((set) => set.id === next.id);
  return {
    ...held,
    sets: known ? held.sets.map((set) => (set.id === next.id ? next : set)) : [...held.sets, next],
  };
}

export function removeRuleSet(held: ReimbursementSettings, id: string): ReimbursementSettings {
  return {
    sets: held.sets.filter((set) => set.id !== id),
    lastId: held.lastId === id ? null : held.lastId,
  };
}

export function termsOf(set: ReimbursementTerms): ReimbursementTerms {
  const { name, percentage, maxIsk, windowDays, overrides } = set;
  return {
    name,
    percentage,
    maxIsk,
    windowDays,
    overrides: overrides.map((override) => ({ ...override })),
  };
}

export function chosenTerms(
  held: ReimbursementSettings,
  choice: string,
  own: ReimbursementTerms | null
): ReimbursementTerms | null {
  if (choice === 'keep') return own;
  const set = held.sets.find((entry) => entry.id === choice);
  return set ? termsOf(set) : null;
}
