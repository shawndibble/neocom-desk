import {
  MAX_CLAIM_WINDOW_DAYS,
  type HullRule,
  type HullRuleKind,
  type HullRuleScope,
  type SrpSettings,
  type SrpSettingsPatch,
} from '../srpTypes';

export type RuleChoice = 'none' | HullRuleKind;

export interface RuleDraft {
  kind: RuleChoice;
  isk: string;
  doctrineIds: string[];
  pct?: string;
}

export interface SrpSettingsForm {
  enabled: boolean;
  killmailPct: string;
  appraisalPct: string;
  windowDays: string;
  requireFleetOrFc: boolean;
  rules: Record<string, RuleDraft>;
}

export const NO_RULE: RuleDraft = { kind: 'none', isk: '', doctrineIds: [] };
const MAX_FIXED_ISK = 1e13;

export const ruleKey = (scope: HullRuleScope, id: number) => `${scope}:${id}`;

export function ruleOf(form: SrpSettingsForm, scope: HullRuleScope, id: number): RuleDraft {
  return form.rules[ruleKey(scope, id)] ?? NO_RULE;
}

export function setRule(
  form: SrpSettingsForm,
  scope: HullRuleScope,
  id: number,
  rule: RuleDraft
): SrpSettingsForm {
  const next = rule.kind === 'none' ? { ...rule, doctrineIds: [] } : rule;
  return { ...form, rules: { ...form.rules, [ruleKey(scope, id)]: next } };
}

export function setDoctrineIds(
  form: SrpSettingsForm,
  hullId: number,
  doctrineIds: string[]
): SrpSettingsForm {
  const rule = ruleOf(form, 'hull', hullId);
  return rule.kind === 'none' ? form : setRule(form, 'hull', hullId, { ...rule, doctrineIds });
}

export function formFromSettings(s: SrpSettings): SrpSettingsForm {
  const rules: Record<string, RuleDraft> = {};
  for (const r of s.hullRules) {
    rules[ruleKey(r.scope, r.id)] = {
      kind: r.kind,
      isk: r.kind === 'pay-fixed' ? String(r.iskAmount) : '',
      doctrineIds: [...(r.doctrineIds ?? [])],
    };
  }
  return {
    enabled: s.enabled,
    killmailPct: s.killmailPct === null ? '' : String(s.killmailPct),
    appraisalPct: s.appraisalPct === null ? '' : String(s.appraisalPct),
    windowDays: String(s.windowDays),
    requireFleetOrFc: s.requireFleetOrFc,
    rules,
  };
}

function parsePct(value: string): number | null | 'invalid' {
  if (value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 100 ? n : 'invalid';
}

function parseWindow(value: string): number | null {
  const n = Number(value);
  return value.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= MAX_CLAIM_WINDOW_DAYS
    ? n
    : null;
}

function parseFixed(value: string): number | null {
  const n = Number(value);
  return value.trim() !== '' && Number.isFinite(n) && n >= 1 && n <= MAX_FIXED_ISK ? n : null;
}

export interface FormProblems {
  ownPct: string[];
  killmailPct: boolean;
  appraisalPct: boolean;
  windowDays: boolean;
  fixedIsk: string[];
  percentRuleWithoutPercent: boolean;
  count: number;
}

export function formProblems(form: SrpSettingsForm): FormProblems {
  const entries = Object.entries(form.rules);
  const fixedIsk = entries
    .filter(([, r]) => r.kind === 'pay-fixed' && parseFixed(r.isk) === null)
    .map(([key]) => key);
  const km = parsePct(form.killmailPct);
  const ap = parsePct(form.appraisalPct);
  const ownPct = entries
    .filter(([, r]) => r.kind === 'pay-percent' && parsePct(r.pct ?? '') === 'invalid')
    .map(([key]) => key);
  const percentRuleWithoutPercent =
    km === null &&
    ap === null &&
    entries.some(([, r]) => r.kind === 'pay-percent' && !r.pct?.trim());
  const problems = {
    killmailPct: km === 'invalid',
    appraisalPct: ap === 'invalid',
    windowDays: parseWindow(form.windowDays) === null,
    fixedIsk,
    ownPct,
    percentRuleWithoutPercent,
  };
  const count =
    Number(problems.killmailPct) +
    Number(problems.appraisalPct) +
    Number(problems.windowDays) +
    fixedIsk.length +
    ownPct.length +
    Number(percentRuleWithoutPercent);
  return { ...problems, count };
}

function rulesOf(form: SrpSettingsForm, live?: ReadonlySet<string>): HullRule[] {
  const out: HullRule[] = [];
  for (const [key, draft] of Object.entries(form.rules)) {
    if (draft.kind === 'none') continue;
    const [scope, id] = key.split(':') as [HullRuleScope, string];
    const ids = scope === 'hull' ? draft.doctrineIds.filter((d) => !live || live.has(d)) : [];
    const base = {
      scope,
      id: Number(id),
      ...(ids.length > 0 ? { doctrineIds: [...ids].sort() } : {}),
    };
    if (draft.kind === 'pay-fixed') {
      out.push({ ...base, kind: 'pay-fixed', iskAmount: parseFixed(draft.isk) ?? 0 });
    } else if (draft.kind === 'pay-percent') {
      out.push({ ...base, kind: 'pay-percent' });
    } else {
      out.push({ ...base, kind: draft.kind });
    }
  }
  return out.sort((a, b) => (a.scope === b.scope ? a.id - b.id : a.scope === 'class' ? -1 : 1));
}

const sameRules = (a: HullRule[], b: HullRule[]) => JSON.stringify(a) === JSON.stringify(b);

export function formToPatch(
  form: SrpSettingsForm,
  saved: SrpSettings,
  liveDoctrineIds?: ReadonlySet<string>
): SrpSettingsPatch {
  const patch: SrpSettingsPatch = {};
  const km = parsePct(form.killmailPct);
  const ap = parsePct(form.appraisalPct);
  if (km !== 'invalid' && km !== saved.killmailPct) patch.killmailPct = km;
  if (ap !== 'invalid' && ap !== saved.appraisalPct) patch.appraisalPct = ap;
  const days = parseWindow(form.windowDays);
  if (days !== null && days !== saved.windowDays) patch.windowDays = days;
  if (form.requireFleetOrFc !== saved.requireFleetOrFc)
    patch.requireFleetOrFc = form.requireFleetOrFc;
  const rules = rulesOf(form, liveDoctrineIds);
  if (!sameRules(rules, rulesOf(formFromSettings(saved), liveDoctrineIds))) patch.hullRules = rules;
  return patch;
}

export function formIsDirty(
  form: SrpSettingsForm,
  saved: SrpSettings,
  liveDoctrineIds?: ReadonlySet<string>
): boolean {
  return (
    form.enabled !== saved.enabled ||
    Object.keys(formToPatch(form, saved, liveDoctrineIds)).length > 0
  );
}
