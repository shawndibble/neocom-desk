import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ValueList, ValueRow } from '@/components/ui';
import type { ReimbursementOverride, ReimbursementTerms } from '@/engine/fleets/reimbursement';
import { formatIsk } from '@/lib/isk';
import { basePays } from './basePays';

function InlineTerms({ children }: { children: ReactNode }) {
  return <dl className="flex flex-wrap gap-x-6 gap-y-1">{children}</dl>;
}

function InlineTerm({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="text-text-dim">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function TermsList({
  terms,
  inline = false,
}: {
  terms: ReimbursementTerms;
  inline?: boolean;
}) {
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
  const Row = inline ? InlineTerm : ValueRow;
  const List = inline ? InlineTerms : ValueList;
  return (
    <List>
      <Row label={t('fleets.reimbursement.terms.pays')} value={basePays(terms, t)} />
      {terms.doctrine && (
        <Row
          label={t('fleets.reimbursement.terms.doctrine')}
          value={
            terms.doctrine.kind === 'only'
              ? t('fleets.reimbursement.terms.doctrineOnly')
              : t('fleets.reimbursement.terms.ofLoss', { pct: terms.doctrine.percent })
          }
        />
      )}
      {terms.maxIsk !== null && (
        <Row
          label={t('fleets.reimbursement.terms.max')}
          value={t('fleets.reimbursement.terms.isk', { isk: formatIsk(terms.maxIsk) })}
        />
      )}
      <Row
        label={t('fleets.reimbursement.terms.window')}
        value={t('fleets.reimbursement.terms.days', { count: terms.windowDays })}
      />
      {terms.overrides.map((override) => (
        <Row
          key={`${override.scope}:${override.id}`}
          label={override.name}
          value={pays(override)}
        />
      ))}
    </List>
  );
}
