import { useTranslation } from 'react-i18next';
import { MenuCheckboxItem, MenuItem } from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { EntityShowInfoMenuItem } from '@/features/corp/corpRowMenus';
import { systemDotlanUrl } from '@/lib/dotlan';
import { systemZkillUrl } from '@/lib/zkillboard';
import { useAreaParams } from './area/useMarkedArea';
import { useJumpDriveRange } from './jumpDrive/jumpDriveStore';

interface MenuSystem {
  id: number;
  name: string;
}

export function JumpRangeMenuItem({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const on = useJumpDriveRange((s) => s.originId === systemId);
  const toggle = useJumpDriveRange((s) => s.toggle);
  return (
    <MenuCheckboxItem checked={on} onCheckedChange={() => toggle(systemId)}>
      {t('travel.starMap.jumpDrive.fromHere')}
    </MenuCheckboxItem>
  );
}

export function MarkAreaMenuItem({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const { centreId, toggle } = useAreaParams();
  return (
    <MenuCheckboxItem checked={centreId === systemId} onCheckedChange={() => toggle(systemId)}>
      {t('travel.starMap.area.markHere')}
    </MenuCheckboxItem>
  );
}

export function SystemShowInfoMenuItem({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  return (
    <EntityShowInfoMenuItem entity={{ kind: 'place', id: systemId }}>
      {t('placeInfo.title')}
    </EntityShowInfoMenuItem>
  );
}

export function ZkillMenuItem({ system }: { system: MenuSystem }) {
  const { t } = useTranslation();
  return (
    <MenuItem asChild>
      <ExternalLink
        variant="bare"
        href={systemZkillUrl(system.id)}
        aria-label={t('travel.zkillboardLabel', { system: system.name })}
      >
        {t('travel.starMap.panel.zkillboard')}
      </ExternalLink>
    </MenuItem>
  );
}

export function DotlanMenuItem({ system }: { system: MenuSystem }) {
  const { t } = useTranslation();
  return (
    <MenuItem asChild>
      <ExternalLink
        variant="bare"
        href={systemDotlanUrl(system.name)}
        aria-label={t('travel.starMap.panel.dotlanLabel', { system: system.name })}
      >
        {t('travel.starMap.panel.dotlan')}
      </ExternalLink>
    </MenuItem>
  );
}
