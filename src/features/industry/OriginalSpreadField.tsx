import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { InfoTooltip } from '@/components/ui';
import { spreadOriginalPrice } from '@/engine/industry/blueprintAcquisition';
import { formatIsk } from '@/lib/isk';
import { parseSpreadJobs } from './planInputParsers';
import { SourcingInput } from './SourcingInput';

interface OriginalSpreadFieldProps {
  spreadJobs: number | undefined;
  price: number | undefined;
  onChange: (spreadJobs: number | undefined) => void;
}

export function OriginalSpreadField({ spreadJobs, price, onChange }: OriginalSpreadFieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const share =
    spreadJobs !== undefined && price !== undefined
      ? t('industry.originalSpreadJobsShare', {
          share: formatIsk(spreadOriginalPrice(price, spreadJobs)),
          price: formatIsk(price),
        })
      : null;
  return (
    <section className="ml-auto flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-xs text-text-dim">
          {t('industry.originalSpreadJobs')}
        </label>
        <SourcingInput
          id={id}
          value={spreadJobs}
          label={t('industry.originalSpreadJobs')}
          inputMode="numeric"
          widthClassName="w-20"
          size="sm"
          placeholder={t('industry.originalSpreadJobsPlaceholder')}
          mine={spreadJobs !== undefined}
          parse={(raw) => parseSpreadJobs(spreadJobs, raw)}
          onCommit={onChange}
        />
        <span className="text-xs text-text-dim">{t('industry.originalSpreadJobsUnit')}</span>
        <InfoTooltip
          label={t('industry.originalSpreadJobsTooltipLabel')}
          content={t('industry.originalSpreadJobsTooltip')}
        />
      </div>
      {share && <span className="text-[0.6875rem] text-text-dim">{share}</span>}
    </section>
  );
}
