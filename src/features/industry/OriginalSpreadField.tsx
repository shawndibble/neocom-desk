import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, Fields, InfoTooltip } from '@/components/ui';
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
    <Fields variant="stacked">
      <Field
        htmlFor={id}
        label={
          <span className="flex items-center gap-1">
            {t('industry.originalSpreadJobs')}
            <InfoTooltip
              label={t('industry.originalSpreadJobsTooltipLabel')}
              content={t('industry.originalSpreadJobsTooltip')}
            />
          </span>
        }
        note={share}
      >
        <span className="flex items-center gap-2">
          <SourcingInput
            id={id}
            value={spreadJobs}
            label={t('industry.originalSpreadJobs')}
            inputMode="numeric"
            widthClassName="w-32"
            size="md"
            placeholder={t('industry.originalSpreadJobsPlaceholder')}
            mine={spreadJobs !== undefined}
            parse={(raw) => parseSpreadJobs(spreadJobs, raw)}
            onCommit={onChange}
          />
          <span className="text-text-dim">{t('industry.originalSpreadJobsUnit')}</span>
        </span>
      </Field>
    </Fields>
  );
}
