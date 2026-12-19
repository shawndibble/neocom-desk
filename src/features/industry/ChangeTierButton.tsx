import { useTranslation } from 'react-i18next';
import { linkClassName } from './materialsTableStyle';

export function ChangeTierButton({ name, onClick }: { name: string; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-label={t('industry.errands.changeTierFor', { material: name })}
      className={linkClassName('blueprint')}
      onClick={onClick}
    >
      {t('industry.errands.changeTier')}
    </button>
  );
}
