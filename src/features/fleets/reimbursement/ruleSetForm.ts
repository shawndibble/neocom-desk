import {
  REIMBURSEMENT_LIMITS,
  type DoctrinePolicy,
  type ReimbursementOverride,
  type ReimbursementOverrideKind,
} from '@/engine/fleets/reimbursement';
import type { ReimbursementRuleSet } from '@/engine/fleets/settings';
import {
  formProblems,
  ruleKey,
  type RuleChoice,
  type RuleDraft,
  type SrpSettingsForm,
} from '@/features/corp/srp/srpSettingsForm';
import type { HullRuleScope } from '@/features/corp/srpTypes';

const DEFAULT_PERCENT = '50';
const DEFAULT_WINDOW = '7';

export type DoctrineChoice = 'any' | DoctrinePolicy['kind'];

export interface RuleSetDraft {
  name: string;
  max: string;
  doctrine: DoctrineChoice;
  doctrinePct: string;
  names: Record<string, string>;
  rules: SrpSettingsForm;
}

export type RuleSetProblem =
  'name' | 'percent' | 'max' | 'window' | 'doctrine' | 'override' | 'tooMany';

const KIND_OF_CHOICE: Record<Exclude<RuleChoice, 'none'>, ReimbursementOverrideKind> = {
  'pay-fixed': 'fixed',
  'pay-percent': 'percent',
  'officer-decides': 'officer',
  'not-covered': 'not-covered',
};

const CHOICE_OF_KIND: Record<ReimbursementOverrideKind, RuleChoice> = {
  fixed: 'pay-fixed',
  percent: 'pay-percent',
  officer: 'officer-decides',
  'not-covered': 'not-covered',
};

const text = (value: number | null | undefined) => (value == null ? '' : String(value));

function ruleDraft({ kind, value }: ReimbursementOverride): RuleDraft {
  return {
    kind: CHOICE_OF_KIND[kind],
    isk: kind === 'fixed' ? String(value) : '',
    doctrineIds: [],
    ...(kind === 'percent' && value > 0 ? { pct: String(value) } : {}),
  };
}

export function draftFromSet(set: ReimbursementRuleSet | null): RuleSetDraft {
  const overrides = set?.overrides ?? [];
  return {
    name: set?.name ?? '',
    max: text(set?.maxIsk),
    doctrine: set?.doctrine?.kind ?? 'any',
    doctrinePct: set?.doctrine?.kind === 'percent' ? String(set.doctrine.percent) : '100',
    names: Object.fromEntries(overrides.map((o) => [ruleKey(o.scope, o.id), o.name])),
    rules: {
      enabled: false,
      requireFleetOrFc: false,
      killmailPct: set ? text(set.percentage) : DEFAULT_PERCENT,
      appraisalPct: text(set?.appraisalPct),
      windowDays: set ? String(set.windowDays) : DEFAULT_WINDOW,
      rules: Object.fromEntries(overrides.map((o) => [ruleKey(o.scope, o.id), ruleDraft(o)])),
    },
  };
}

const activeRules = (draft: RuleSetDraft) =>
  Object.entries(draft.rules.rules).filter(([, rule]) => rule.kind !== 'none');

const validMax = (max: string) => {
  const value = Number(max);
  return max.trim() === '' || (Number.isInteger(value) && value >= 1);
};

export function draftProblem(draft: RuleSetDraft): RuleSetProblem | null {
  const problems = formProblems(draft.rules);
  const days = Number(draft.rules.windowDays);
  const doctrinePct = Number(draft.doctrinePct);
  if (draft.name.trim() === '') return 'name';
  if (problems.killmailPct || problems.appraisalPct || problems.percentRuleWithoutPercent) {
    return 'percent';
  }
  if (!validMax(draft.max) || Number(draft.max) > REIMBURSEMENT_LIMITS.isk) return 'max';
  if (!Number.isInteger(days) || days < 1 || days > REIMBURSEMENT_LIMITS.windowDays) {
    return 'window';
  }
  if (draft.doctrine === 'percent' && !(doctrinePct >= 1 && doctrinePct <= 100)) return 'doctrine';
  if (problems.fixedIsk.length > 0 || problems.ownPct.length > 0) return 'override';
  return activeRules(draft).length > REIMBURSEMENT_LIMITS.overrides ? 'tooMany' : null;
}

const percentOf = (value: string) => (value.trim() === '' ? null : Number(value));

export function setFromDraft(
  draft: RuleSetDraft,
  id: string,
  nameOf: (scope: HullRuleScope, id: number) => string | undefined
): ReimbursementRuleSet {
  const appraisalPct = percentOf(draft.rules.appraisalPct);
  const overrides = activeRules(draft).map(([key, rule]): ReimbursementOverride => {
    const [scope, rawId] = key.split(':') as [HullRuleScope, string];
    const hullId = Number(rawId);
    const kind = KIND_OF_CHOICE[rule.kind as Exclude<RuleChoice, 'none'>];
    const value =
      kind === 'fixed'
        ? Math.floor(Number(rule.isk))
        : kind === 'percent'
          ? (percentOf(rule.pct ?? '') ?? 0)
          : 0;
    const name = draft.names[key] ?? nameOf(scope, hullId) ?? `#${hullId}`;
    return { scope, id: hullId, name, kind, value };
  });
  return {
    id,
    name: draft.name.trim(),
    percentage: percentOf(draft.rules.killmailPct),
    ...(appraisalPct === null ? {} : { appraisalPct }),
    ...(draft.doctrine === 'only' ? { doctrine: { kind: 'only' as const } } : {}),
    ...(draft.doctrine === 'percent'
      ? { doctrine: { kind: 'percent' as const, percent: Number(draft.doctrinePct) } }
      : {}),
    maxIsk: draft.max.trim() === '' ? null : Math.floor(Number(draft.max)),
    windowDays: Number(draft.rules.windowDays),
    overrides,
  };
}
