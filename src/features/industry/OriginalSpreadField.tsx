import { useTranslation } from 'react-i18next';
import { InfoTooltip } from '@/components/ui';
import { originalSpreadJobsOf } from '@/engine/industry/blueprintAcquisition';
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
  const jobs = originalSpreadJobsOf(spreadJobs);
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-center gap-1">
        <label htmlFor="blueprint-original-spread">{t('industry.originalSpreadJobs')}</label>
        <InfoTooltip
          label={t('industry.originalSpreadJobsTooltipLabel')}
          content={t('industry.originalSpreadJobsTooltip')}
        />
      </span>
      <SourcingInput
        id="blueprint-original-spread"
        value={jobs}
        label={t('industry.originalSpreadJobs')}
        inputMode="numeric"
        widthClassName="w-32"
        size="md"
        placeholder={t('industry.originalSpreadJobsPlaceholder')}
        mine={jobs !== undefined}
        parse={(raw) => parseSpreadJobs(jobs, raw)}
        onCommit={onChange}
      />
      {jobs !== undefined && price !== undefined && (
        <p className="text-text-dim">
          {t('industry.originalSpreadJobsShare', {
            share: formatIsk(price / jobs),
            price: formatIsk(price),
          })}
        </p>
      )}
    </div>
  );
}
