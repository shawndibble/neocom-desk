import { HttpsError } from 'firebase-functions/v2/https';
import { boundedString, record } from './communities.js';
import {
  REIMBURSEMENT_LIMITS,
  type ReimbursementOverride,
  type ReimbursementTerms,
} from './fleetReimbursement.js';
import { intIn, oneOf } from './inputParse.js';

function parseOverride(value: unknown): ReimbursementOverride {
  const d = record(value);
  const kind = oneOf(d.kind, 'override.kind', ['percent', 'fixed', 'not-covered'] as const);
  const max = kind === 'percent' ? 100 : REIMBURSEMENT_LIMITS.isk;
  return {
    scope: oneOf(d.scope, 'override.scope', ['hull', 'class'] as const),
    id: intIn(d.id, 'override.id', 1, Number.MAX_SAFE_INTEGER),
    name: boundedString(d.name, 'override.name', REIMBURSEMENT_LIMITS.overrideName),
    kind,
    value: intIn(d.value, 'override.value', kind === 'not-covered' ? 0 : 1, max),
  };
}

export function parseTerms(value: unknown): ReimbursementTerms {
  const d = record(value);
  if (!Array.isArray(d.overrides) || d.overrides.length > REIMBURSEMENT_LIMITS.overrides) {
    throw new HttpsError(
      'invalid-argument',
      `overrides must be a list of at most ${REIMBURSEMENT_LIMITS.overrides}`
    );
  }
  return {
    name: boundedString(d.name, 'reimbursement.name', REIMBURSEMENT_LIMITS.name),
    percentage: intIn(d.percentage, 'reimbursement.percentage', 1, 100),
    maxIsk:
      d.maxIsk === null || d.maxIsk === undefined
        ? null
        : intIn(d.maxIsk, 'reimbursement.maxIsk', 1, REIMBURSEMENT_LIMITS.isk),
    windowDays: intIn(d.windowDays, 'reimbursement.windowDays', 1, REIMBURSEMENT_LIMITS.windowDays),
    overrides: d.overrides.map(parseOverride),
  };
}
