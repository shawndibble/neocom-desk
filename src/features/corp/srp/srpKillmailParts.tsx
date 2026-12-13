import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Spinner } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { formatPercentDifference, percentDifference, shipFitValue } from '@/engine/srpAppraisal';
import { formatIsk } from '@/lib/isk';
import type { DoctrineCheckRecord } from '../srpTypes';
import { offDoctrineCount } from './killmailFit';

export type Read<T> = 'loading' | 'failed' | T;

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 text-sm tabular-nums">
      <dt className="text-text-dim">{label}</dt>
      <dd className="ml-auto text-right">{children}</dd>
    </div>
  );
}

export function HullFitRow({
  hullValue,
  fitValue,
}: {
  hullValue: number | null;
  fitValue: number | null;
}) {
  const { t } = useTranslation();
  if (hullValue === null && fitValue === null) return null;
  const isk = (value: number | null) => (value === null ? '-' : formatIsk(value));
  return (
    <Row label={t('srpKillmail.hullFit')}>
      {isk(hullValue)} / {isk(fitValue)}
    </Row>
  );
}

export function OffDoctrineLine({ check }: { check: DoctrineCheckRecord | undefined }) {
  const { t } = useTranslation();
  const count = offDoctrineCount(check);
  if (!check || check.status === 'not-checked') return null;
  return (
    <div className="mt-2 space-y-1 text-xs">
      <p className="text-text-dim">
        {t('srpKillmail.checkedAgainst', {
          name: check.doctrineName ?? t('srp.doctrine.unnamed'),
        })}
      </p>
      {check.status === 'off-doctrine' && (
        <p className="flex items-center gap-1 text-warning">
          <Icon.Warn size={Icon.ICON_SIZE.sm} aria-hidden="true" />
          {count > 0
            ? t('srpKillmail.offDoctrine', { count })
            : t('srpKillmail.offDoctrineMissing')}
        </p>
      )}
    </div>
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
