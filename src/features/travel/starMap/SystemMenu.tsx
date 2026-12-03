import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuCheckboxItem, MenuItem } from '@/components/ui';
import { ArrangedMenuItems, MenuGroup } from '@/components/ui/RowActions';
import { ContextMenuContent } from '@/components/ui/ContextMenu';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { useOpenAfterMenu } from '@/components/ui/useOpenAfterMenu';
import { EntityShowInfoMenuItem } from '@/features/corp/corpRowMenus';
import { systemDotlanUrl } from '@/lib/dotlan';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { systemZkillUrl } from '@/lib/zkillboard';
import { SetWaypointMenuItem } from '../SetWaypointMenuItem';
import { SystemNoteAnchor, SystemNoteMenuItem } from '../SystemNote';
import { useSystemNotes } from '../systemNotes';
import { useJumpDriveRange } from './jumpDrive/jumpDriveStore';
import { useSystemActions, type SystemAction } from './systemActions';
import { SYSTEM_MENU_PX } from './systemMenuWidth';
import type { SystemMenuTarget } from './StarMap';
import type { MapTrip } from './starMapContext';

function ActionItem({ action }: { action: SystemAction }) {
  return (
    <MenuItem disabled={action.disabled} onSelect={action.onClick}>
      {action.name}
    </MenuItem>
  );
}

export function SystemMenu({
  system,
  anchorX,
  anchorY,
  trip,
}: SystemMenuTarget & { trip: MapTrip }) {
  const { t } = useTranslation();
  useHydratedStore(useSystemNotes);
  const { stop, start, avoid } = useSystemActions(system, trip);
  const jumpFromHere = useJumpDriveRange((s) => s.originId === system.id);
  const toggleJump = useJumpDriveRange((s) => s.toggle);
  const [noteOpen, setNoteOpen] = useState(false);
  const afterMenu = useOpenAfterMenu();
  return (
    <>
      <ContextMenuContent
        aria-label={t('travel.starMap.menu.label', { system: system.name })}
        onCloseAutoFocus={afterMenu.onCloseAutoFocus}
        style={{ width: SYSTEM_MENU_PX }}
      >
        <ArrangedMenuItems
          items={
            <>
              <MenuGroup id="primary">
                <ActionItem action={stop} />
                <ActionItem action={start} />

                <MenuCheckboxItem
                  checked={avoid.pressed}
                  disabled={avoid.disabled}
                  onCheckedChange={avoid.onClick}
                >
                  {avoid.name}
                </MenuCheckboxItem>
                <SystemNoteMenuItem
                  systemId={system.id}
                  onSelect={() => afterMenu.run(() => setNoteOpen(true), { keepFocus: true })}
                />
                <MenuCheckboxItem
                  checked={jumpFromHere}
                  onCheckedChange={() => toggleJump(system.id)}
                >
                  {t('travel.starMap.jumpDrive.fromHere')}
                </MenuCheckboxItem>
              </MenuGroup>
              <MenuGroup id="game">
                <SetWaypointMenuItem
                  locationId={system.id}
                  placeName={system.name}
                  withViewRoute={false}
                />
              </MenuGroup>
              <MenuGroup id="other">
                <EntityShowInfoMenuItem entity={{ kind: 'place', id: system.id }}>
                  {t('placeInfo.title')}
                </EntityShowInfoMenuItem>
                <MenuItem asChild>
                  <ExternalLink
                    variant="bare"
                    href={systemZkillUrl(system.id)}
                    aria-label={t('travel.zkillboardLabel', { system: system.name })}
                  >
                    {t('travel.starMap.panel.zkillboard')}
                  </ExternalLink>
                </MenuItem>
                <MenuItem asChild>
                  <ExternalLink
                    variant="bare"
                    href={systemDotlanUrl(system.name)}
                    aria-label={t('travel.starMap.panel.dotlanLabel', { system: system.name })}
                  >
                    {t('travel.starMap.panel.dotlan')}
                  </ExternalLink>
                </MenuItem>
              </MenuGroup>
            </>
          }
        />
      </ContextMenuContent>
      <div className="pointer-events-none absolute" style={{ left: anchorX, top: anchorY }}>
        <SystemNoteAnchor
          systemId={system.id}
          name={system.name}
          open={noteOpen}
          onOpenChange={setNoteOpen}
        >
          <span className="size-0" />
        </SystemNoteAnchor>
      </div>
    </>
  );
}
