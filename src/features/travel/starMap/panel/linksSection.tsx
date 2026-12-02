import { useTranslation } from 'react-i18next';
import { ExternalLink, ExternalMark } from '@/components/ui/ExternalLink';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { systemZkillUrl } from '@/lib/zkillboard';
import type { PanelSectionProps } from './types';

export const order = 50;

const ROW = cx(
  'flex min-h-11 w-full items-center gap-3 px-1 text-sm text-text hover:bg-panel-2',
  interactiveClassName,
  focusRingClassName
);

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
      href: `https://evemaps.dotlan.net/system/${encodeURIComponent(system.name.replace(/ /g, '_'))}`,
      icon: <Icon.Location />,
      label: t('travel.starMap.panel.dotlan'),
    },
  ];
  return (
    <div className="divide-y divide-line border-y border-line">
      {links.map((l) => (
        <ExternalLink key={l.key} variant="bare" mark="none" href={l.href} className={ROW}>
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
