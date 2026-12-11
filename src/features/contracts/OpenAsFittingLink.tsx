import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { buttonClassName } from '@/components/ui';
import { CONTRACT_FITTING_ORIGIN } from '@/features/fittings/fittingRoutes';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { contractFittingLocation, type ContractLine } from './contractFittingLink';

export function OpenAsFittingLink({
  contractId,
  lines,
}: {
  contractId: number;
  lines: readonly ContractLine[] | undefined;
}) {
  const { t } = useTranslation();
  const loader = useCallback(() => contractFittingLocation(lines ?? []), [lines]);
  const location = useKeyedLoad(lines === undefined ? null : String(contractId), loader);
  if (location.status !== 'ready' || location.data === null) return null;
  return (
    <Link
      to={location.data}
      state={CONTRACT_FITTING_ORIGIN}
      className={buttonClassName({ size: 'sm' })}
    >
      <span className="whitespace-nowrap">{t('contractDetail.openAsFitting')}</span>
    </Link>
  );
}
