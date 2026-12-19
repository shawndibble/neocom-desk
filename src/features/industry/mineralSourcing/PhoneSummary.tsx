import { useTranslation } from 'react-i18next';
import { ValueList, ValueRow } from '@/components/ui/ValueList';
import { formatIsk } from '@/lib/isk';
import { formatVolume } from '../format';

export function PhoneSummary({
  spend,
  saving,
  haul,
  mineralHaul,
  ownValue,
  spareValue,
}: {
  spend: number | null;
  saving: number | null;
  haul: number;
  mineralHaul: number | null;
  ownValue: number;
  spareValue: number;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      <div>
        <p className="text-xs text-text-dim uppercase">{t('industry.minerals.spend')}</p>
        <p className="text-3xl font-bold tabular-nums">
          {spend === null ? '—' : t('industry.minerals.isk', { amount: formatIsk(spend) })}
        </p>
        {saving !== null && (
          <p className={saving > 0 ? 'font-semibold text-success' : 'font-semibold text-warning'}>
            {t(saving > 0 ? 'industry.minerals.savesLine' : 'industry.minerals.costsLine', {
              amount: formatIsk(Math.abs(saving)),
            })}
          </p>
        )}
        {saving !== null && spareValue > 0 && (
          <p className="text-xs text-text-dim">
            {t('industry.minerals.spareCredit', { amount: formatIsk(spareValue) })}
          </p>
        )}
      </div>
      <ValueList>
        <ValueRow label={t('industry.minerals.haul')} value={formatVolume(haul)} />
        {mineralHaul !== null && (
          <ValueRow
            label={t('industry.minerals.haulIfMinerals')}
            value={formatVolume(mineralHaul)}
          />
        )}
        {ownValue > 0 && (
          <ValueRow
            label={t('industry.minerals.ownValue')}
            value={t('industry.minerals.isk', { amount: formatIsk(ownValue) })}
          />
        )}
      </ValueList>
    </div>
  );
}
