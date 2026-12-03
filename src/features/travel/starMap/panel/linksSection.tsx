import { useTranslation } from 'react-i18next';
import { ExternalLink, ExternalMark } from '@/components/ui/ExternalLink';
import { focusRingInsetClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { systemDotlanUrl } from '@/lib/dotlan';
import { systemZkillUrl } from '@/lib/zkillboard';
import { JumpDriveRow } from '../jumpDrive/JumpDriveRow';
import { linkRowClassName, panelListClassName } from './linkRow';
import type { PanelSectionProps } from './types';

export const order = 50;

export default function LinksSection({ system }: PanelSectionProps) {
  const { t } = useTranslation();
  const links = [
    {
      key: 'zkb',
      href: systemZkillUrl(system.id),
      icon: <Icon.ChargeLoaded />,
      label: t('travel.starMap.panel.zkillboard'),
    },
    {
      key: 'dotlan',
      href: systemDotlanUrl(system.name),
      icon: <Icon.Location />,
      label: t('travel.starMap.panel.dotlan'),
    },
  ];
  return (
    <div className={panelListClassName}>
      <JumpDriveRow systemId={system.id} />
      {links.map((l) => (
        <ExternalLink
          key={l.key}
          variant="bare"
          mark="none"
          href={l.href}
          className={cx(linkRowClassName, focusRingInsetClassName)}
        >
          <span aria-hidden="true" className="text-text-dim">
            {l.icon}
          </span>
          <span className="flex-1">{l.label}</span>
          <ExternalMark className="text-text-dim" />
        </ExternalLink>
      ))}
    </div>
  );
}
