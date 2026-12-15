import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';

export function UseGameLocationButton({
  onReset,
  close,
  label,
}: {
  onReset: () => void;
  close: () => void;
  label?: string;
}) {
  const { t } = useTranslation();
  return (
    <Button
      size="sm"
      onClick={() => {
        onReset();
        close();
      }}
    >
      {label ?? t('jumpRange.useGameLocation')}
    </Button>
  );
}
