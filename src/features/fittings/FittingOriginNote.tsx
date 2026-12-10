import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui';
import { readFittingOrigin, withoutFittingOrigin } from './fittingRoutes';

export function FittingOriginNote() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  if (readFittingOrigin(location.state) === null) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <p className="min-w-0">
        <span className="font-semibold text-warning">{t('fittings.origin.contract')}</span>{' '}
        <span className="text-text-dim">{t('fittings.origin.contractDetail')}</span>
      </p>
      <Button
        size="sm"
        onClick={() =>
          void navigate(
            { pathname: location.pathname, search: location.search, hash: location.hash },
            { replace: true, state: withoutFittingOrigin(location.state) }
          )
        }
      >
        {t('fittings.origin.dismiss')}
      </Button>
    </div>
  );
}
