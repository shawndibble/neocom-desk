import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';

export function SoldPerDayFailedNote({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <p role="alert" className="m-0 flex flex-wrap items-center gap-2 text-xs text-text-dim">
      <span>{t('market.appraisal.soldPerDayFailed')}</span>
      <Button size="sm" onClick={onRetry}>
        {t('common.retry')}
      </Button>
    </p>
  );
}
