import { useTranslation } from 'react-i18next';
import { Tooltip } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import type { CommunityTierRow } from './blueprintAcquisitionSources';

export function AskToCopyLink({
  row,
  online,
  onAsk,
}: {
  row: CommunityTierRow;
  online: boolean;
  onAsk: (row: CommunityTierRow) => void;
}) {
  const { t } = useTranslation();
  return (
    <Tooltip content={online ? null : t('common.needsConnection')}>
      <button
        type="button"
        aria-haspopup="dialog"
        className={cx(inlineLinkClassName, 'self-start')}
        aria-disabled={online ? undefined : true}
        onClick={(event) => (online ? onAsk(row) : event.preventDefault())}
      >
        {t('bpcContracts.communityAskToCopyAction', { name: row.memberName })}
      </button>
    </Tooltip>
  );
}
