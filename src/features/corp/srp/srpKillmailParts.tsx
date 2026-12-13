import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Spinner } from '@/components/ui';
import { formatPercentDifference, percentDifference, shipFitValue } from '@/engine/srpAppraisal';
import { formatIsk } from '@/lib/isk';

export type Read<T> = 'loading' | 'failed' | T;

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 text-sm tabular-nums">
      <dt className="text-text-dim">{label}</dt>
      <dd className="ml-auto text-right">{children}</dd>
    </div>
  );
}

export function HullFitRows({
  hullValue,
  fitValue,
}: {
  hullValue: number | null;
  fitValue: number | null;
}) {
  const { t } = useTranslation();
  return (
    <>
      {hullValue !== null && <Row label={t('srpKillmail.hull')}>{formatIsk(hullValue)}</Row>}
      {fitValue !== null && <Row label={t('srpKillmail.fit')}>{formatIsk(fitValue)}</Row>}
    </>
  );
}

export function AppraisalComparison({
  values,
}: {
  values: Read<{ hullValue: number | null; fitValue: number | null; doctrineValue: number | null }>;
}) {
  const { t } = useTranslation();
  if (values === 'loading') return <Spinner size="sm" delayMs={200} />;
  if (values === 'failed') {
    return <p className="text-sm text-text-dim">{t('srpKillmail.appraisal.failed')}</p>;
  }
  const lost = shipFitValue(values.hullValue, values.fitValue);
  const diff = percentDifference(lost, values.doctrineValue);
  return (
    <dl className="space-y-1">
      <Row label={t('srpKillmail.appraisal.lost')}>
        {lost === null ? <span className="text-text-faint">-</span> : formatIsk(lost)}
      </Row>
      <Row label={t('srpKillmail.appraisal.doctrine')}>
        {values.doctrineValue === null ? (
          <span className="text-text-dim">{t('srpKillmail.appraisal.doctrineUnavailable')}</span>
        ) : (
          formatIsk(values.doctrineValue)
        )}
      </Row>
      {diff !== null && (
        <Row label={t('srpKillmail.appraisal.difference')}>
          <b>{formatPercentDifference(diff)}</b>
        </Row>
      )}
    </dl>
  );
}
