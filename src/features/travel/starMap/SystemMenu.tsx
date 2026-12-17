import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuCheckboxItem, MenuItem } from '@/components/ui';
import { ArrangedMenuItems, MenuGroup } from '@/components/ui/RowActions';
import { ContextMenuContent } from '@/components/ui/ContextMenu';
import { useOpenAfterMenu } from '@/components/ui/useOpenAfterMenu';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { SetWaypointMenuItem } from '../SetWaypointMenuItem';
import { SystemNoteAnchor, SystemNoteMenuItem } from '../SystemNote';
import { useSystemNotes } from '../systemNotes';
import {
  DotlanMenuItem,
  JumpRangeMenuItem,
  MarkAreaMenuItem,
  SystemShowInfoMenuItem,
  ZkillMenuItem,
} from './systemMenuItems';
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
  const { stop, start, avoid, jump } = useSystemActions(system, trip);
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
                <MarkAreaMenuItem systemId={system.id} />
                <JumpRangeMenuItem systemId={system.id} />
                {jump && (
                  <MenuItem
                    disabled={jump.disabled}
                    title={jump.reason ?? undefined}
                    onSelect={jump.onClick}
                  >
                    {jump.name}
                  </MenuItem>
                )}
              </MenuGroup>
              <MenuGroup id="game">
                <SetWaypointMenuItem
                  locationId={system.id}
                  placeName={system.name}
                  withViewRoute={false}
                />
              </MenuGroup>
              <MenuGroup id="other">
                <SystemShowInfoMenuItem systemId={system.id} />
                <ZkillMenuItem system={system} />
                <DotlanMenuItem system={system} />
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
