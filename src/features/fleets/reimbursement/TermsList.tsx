import { useTranslation } from 'react-i18next';
import { ValueList, ValueRow } from '@/components/ui';
import type { ReimbursementOverride, ReimbursementTerms } from '@/engine/fleets/reimbursement';
import { formatIsk } from '@/lib/isk';

export function TermsList({ terms }: { terms: ReimbursementTerms }) {
  const { t } = useTranslation();
  const pays = (override: ReimbursementOverride) => {
    if (override.kind === 'not-covered') return t('fleets.reimbursement.terms.notCovered');
    if (override.kind === 'fixed') {
      return t('fleets.reimbursement.terms.isk', { isk: formatIsk(override.value) });
    }
    return t('fleets.reimbursement.terms.ofLoss', { pct: override.value });
  };
  return (
    <ValueList>
      <ValueRow
        label={t('fleets.reimbursement.terms.pays')}
        value={t('fleets.reimbursement.terms.ofLoss', { pct: terms.percentage })}
      />
      {terms.maxIsk !== null && (
        <ValueRow
          label={t('fleets.reimbursement.terms.max')}
          value={t('fleets.reimbursement.terms.isk', { isk: formatIsk(terms.maxIsk) })}
        />
      )}
      <ValueRow
        label={t('fleets.reimbursement.terms.window')}
        value={t('fleets.reimbursement.terms.days', { count: terms.windowDays })}
      />
      {terms.overrides.map((override) => (
        <ValueRow
          key={`${override.scope}:${override.id}`}
          label={override.name}
          value={pays(override)}
        />
      ))}
    </ValueList>
  );
}
