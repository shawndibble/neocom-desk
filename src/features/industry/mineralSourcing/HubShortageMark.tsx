import { useTranslation } from 'react-i18next';
import { Tooltip } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { formatCount } from '@/lib/formatCount';

export interface HubShortage {
  listed: number;
  need: number;
}

export function HubShortageMark({ hub, shortage }: { hub: string; shortage: HubShortage }) {
  const { t } = useTranslation();
  const text = t('industry.minerals.hubShortage', {
    hub,
    listed: formatCount(shortage.listed),
    need: formatCount(shortage.need),
    missing: formatCount(Math.max(0, shortage.need - shortage.listed)),
  });
  return (
    <Tooltip content={text} openOnTap>
      <span role="img" aria-label={text} tabIndex={0} className="inline-flex text-warning">
        <Icon.Warn size={Icon.ICON_SIZE.sm} aria-hidden="true" />
      </span>
    </Tooltip>
  );
}
