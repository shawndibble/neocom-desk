import { HttpsError } from 'firebase-functions/v2/https';
import { boundedString, record } from './communities.js';
import {
  REIMBURSEMENT_LIMITS,
  type DoctrinePolicy,
  type ReimbursementOverride,
  type ReimbursementTerms,
} from './fleetReimbursement.js';
import { intIn, oneOf } from './inputParse.js';

function parseOverride(value: unknown): ReimbursementOverride {
  const d = record(value);
  const kind = oneOf(d.kind, 'override.kind', [
    'percent',
    'fixed',
    'officer',
    'not-covered',
  ] as const);
  const amount =
    kind === 'percent'
      ? d.value === 0
        ? 0
        : percentIn(d.value, 'override.value')
      : intIn(d.value, 'override.value', kind === 'fixed' ? 1 : 0, REIMBURSEMENT_LIMITS.isk);
  return {
    scope: oneOf(d.scope, 'override.scope', ['hull', 'class'] as const),
    id: intIn(d.id, 'override.id', 1, Number.MAX_SAFE_INTEGER),
    name: boundedString(d.name, 'override.name', REIMBURSEMENT_LIMITS.overrideName),
    kind,
    value: amount,
  };
}

function percentIn(value: unknown, field: string): number {
  if (typeof value !== 'number' || !(value >= 1 && value <= 100)) {
    throw new HttpsError('invalid-argument', `${field} must be from 1 to 100`);
  }
  return value;
}

const optionalPercent = (value: unknown, field: string) =>
  value === null || value === undefined ? null : percentIn(value, field);

function parseDoctrine(value: unknown): DoctrinePolicy | null {
  if (value === null || value === undefined) return null;
  const d = record(value);
  const kind = oneOf(d.kind, 'doctrine.kind', ['only', 'percent'] as const);
  return kind === 'only' ? { kind } : { kind, percent: percentIn(d.percent, 'doctrine.percent') };
}

export function parseTerms(value: unknown): ReimbursementTerms {
  const d = record(value);
  if (!Array.isArray(d.overrides) || d.overrides.length > REIMBURSEMENT_LIMITS.overrides) {
    throw new HttpsError(
      'invalid-argument',
      `overrides must be a list of at most ${REIMBURSEMENT_LIMITS.overrides}`
    );
  }
  const appraisalPct = optionalPercent(d.appraisalPct, 'reimbursement.appraisalPct');
  const doctrine = parseDoctrine(d.doctrine);
  return {
    name: boundedString(d.name, 'reimbursement.name', REIMBURSEMENT_LIMITS.name),
    percentage: optionalPercent(d.percentage, 'reimbursement.percentage'),
    ...(appraisalPct === null ? {} : { appraisalPct }),
    ...(doctrine ? { doctrine } : {}),
    maxIsk:
      d.maxIsk === null || d.maxIsk === undefined
        ? null
        : intIn(d.maxIsk, 'reimbursement.maxIsk', 1, REIMBURSEMENT_LIMITS.isk),
    windowDays: intIn(d.windowDays, 'reimbursement.windowDays', 1, REIMBURSEMENT_LIMITS.windowDays),
    overrides: d.overrides.map(parseOverride),
  };
}
