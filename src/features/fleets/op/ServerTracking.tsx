import { useTranslation } from 'react-i18next';
import { IconButton, plainTextActionClassName } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { SERVER_TRACKING_MAX_HOURS } from '../serverTracking';

export function ServerTrackingSwitch({ onStart, busy }: { onStart: () => void; busy: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        className={plainTextActionClassName('py-1')}
        disabled={busy}
        onClick={onStart}
      >
        {t('fleets.op.tracking.server.use')}
      </button>
      <IconButton
        size="sm"
        variant="plain"
        openOnTap
        icon={<Icon.Info />}
        label={t('fleets.op.tracking.server.whatLabel')}
        tooltip={t('fleets.op.tracking.server.what', { hours: SERVER_TRACKING_MAX_HOURS })}
      />
    </span>
  );
}
