import { useTranslation } from 'react-i18next';
import { StatChip } from '@/components/ui';
import { InlinePercent } from './InlinePercent';
import { useRefiningSetup } from './useRefiningSetup';

export function RefiningSetupChips({ short = false }: { short?: boolean }) {
  const { t } = useTranslation();
  const { setup, setYieldRate, setTaxRate } = useRefiningSetup();
  return (
    <>
      <StatChip
        label={t(short ? 'industry.minerals.yieldShort' : 'market.appraisal.refineYield')}
        tooltip={short ? undefined : t('market.appraisal.refineYieldHelp')}
        value={
          <InlinePercent
            fraction={setup.stationRate}
            name={t('market.appraisal.refineYield')}
            min={1}
            max={100}
            onCommit={(fraction) => void setYieldRate(fraction)}
          />
        }
      />
      <StatChip
        label={t(short ? 'industry.minerals.taxShort' : 'market.appraisal.refineTax')}
        tooltip={short ? undefined : t('market.appraisal.refineTaxHelp')}
        value={
          <InlinePercent
            fraction={setup.taxRate}
            name={t('market.appraisal.refineTax')}
            min={0}
            max={100}
            onCommit={(fraction) => void setTaxRate(fraction)}
          />
        }
      />
    </>
  );
}
