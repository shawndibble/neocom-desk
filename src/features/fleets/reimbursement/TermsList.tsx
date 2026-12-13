import { useTranslation } from 'react-i18next';
import { ValueList, ValueRow } from '@/components/ui';
import type { ReimbursementOverride, ReimbursementTerms } from '@/engine/fleets/reimbursement';
import { formatIsk } from '@/lib/isk';
import { basePays } from './basePays';

export function TermsList({ terms }: { terms: ReimbursementTerms }) {
  const { t } = useTranslation();
  const pays = (override: ReimbursementOverride) => {
    if (override.kind === 'not-covered') return t('fleets.reimbursement.terms.notCovered');
    if (override.kind === 'officer') return t('fleets.reimbursement.terms.decided');
    if (override.kind === 'fixed') {
      return t('fleets.reimbursement.terms.isk', { isk: formatIsk(override.value) });
    }
    return override.value > 0
      ? t('fleets.reimbursement.terms.ofLoss', { pct: override.value })
      : basePays(terms, t);
  };
  return (
    <ValueList>
      <ValueRow label={t('fleets.reimbursement.terms.pays')} value={basePays(terms, t)} />
      {terms.doctrine && (
        <ValueRow
          label={t('fleets.reimbursement.terms.doctrine')}
          value={
            terms.doctrine.kind === 'only'
              ? t('fleets.reimbursement.terms.doctrineOnly')
              : t('fleets.reimbursement.terms.ofLoss', { pct: terms.doctrine.percent })
          }
        />
      )}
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
