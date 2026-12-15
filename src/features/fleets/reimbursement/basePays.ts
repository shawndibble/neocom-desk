import type { TFunction } from 'i18next';
import type { ReimbursementTerms } from '@/engine/fleets/reimbursement';

export function basePays({ percentage, appraisalPct }: ReimbursementTerms, t: TFunction): string {
  const loss =
    percentage === null ? null : t('fleets.reimbursement.terms.ofLoss', { pct: percentage });
  const appraisal =
    appraisalPct == null
      ? null
      : t('fleets.reimbursement.terms.ofAppraisal', { pct: appraisalPct });
  if (loss && appraisal) return t('fleets.reimbursement.terms.either', { loss, appraisal });
  return loss ?? appraisal ?? t('fleets.reimbursement.terms.decided');
}
