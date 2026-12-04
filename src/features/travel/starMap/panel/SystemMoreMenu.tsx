import { useRef, useState } from 'react';
import { HeaderMoreMenu } from '@/components/ui/HeaderMoreMenu';
import { MenuSeparator } from '@/components/ui/RowActions';
import { MenuKindContext } from '@/components/ui/rowActionsContext';
import type { MapSystem } from '@/engine/starMap/model';
import { SystemNoteAnchor, SystemNoteMenuItem } from '@/features/travel/SystemNote';
import { useSystemNotes } from '@/features/travel/systemNotes';
import { useHydratedStore } from '@/lib/useHydratedStore';
import {
  DotlanMenuItem,
  JumpRangeMenuItem,
  SystemShowInfoMenuItem,
  ZkillMenuItem,
} from '../systemMenuItems';

export function SystemMoreMenu({ system }: { system: MapSystem }) {
  useHydratedStore(useSystemNotes);
  const [noteOpen, setNoteOpen] = useState(false);
  const noteAfterMenu = useRef(false);
  return (
    <SystemNoteAnchor
      systemId={system.id}
      name={system.name}
      open={noteOpen}
      onOpenChange={setNoteOpen}
    >
      <HeaderMoreMenu
        onCloseAutoFocus={() => {
          if (!noteAfterMenu.current) return;
          noteAfterMenu.current = false;
          setNoteOpen(true);
        }}
      >
        <MenuKindContext.Provider value="dropdown">
          <SystemNoteMenuItem
            systemId={system.id}
            onSelect={() => {
              noteAfterMenu.current = true;
            }}
          />
          <JumpRangeMenuItem systemId={system.id} />
          <MenuSeparator />
          <SystemShowInfoMenuItem systemId={system.id} />
          <ZkillMenuItem system={system} />
          <DotlanMenuItem system={system} />
        </MenuKindContext.Provider>
      </HeaderMoreMenu>
    </SystemNoteAnchor>
  );
}
