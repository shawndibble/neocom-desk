import { useTranslation } from 'react-i18next';
import {
  MenuCheckboxItem,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
} from '@/components/ui';
import { AREA_RADII } from '@/engine/starMap/markedArea';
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

const AREA_OFF = 'off';

export function MarkAreaMenuItem({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const { centreId, radius, mark, clear } = useAreaParams();
  return (
    <MenuSub>
      <MenuSubTrigger>{t('travel.starMap.area.markHere')}</MenuSubTrigger>
      <MenuSubContent>
        <MenuRadioGroup
          value={centreId === systemId ? String(radius) : AREA_OFF}
          onValueChange={(next) => (next === AREA_OFF ? clear() : mark(systemId, Number(next)))}
        >
          <MenuRadioItem value={AREA_OFF}>{t('travel.starMap.area.off')}</MenuRadioItem>
          {AREA_RADII.map((r) => (
            <MenuRadioItem key={r} value={String(r)}>
              {t('travel.starMap.area.radiusValue', { count: r })}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuSubContent>
    </MenuSub>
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
