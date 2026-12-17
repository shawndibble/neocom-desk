import { useState } from 'react';
import { HeaderMoreMenu } from '@/components/ui/HeaderMoreMenu';
import { MenuSeparator } from '@/components/ui/RowActions';
import { MenuKindContext } from '@/components/ui/rowActionsContext';
import { useOpenAfterMenu } from '@/components/ui/useOpenAfterMenu';
import type { MapSystem } from '@/engine/starMap/model';
import { SystemNoteAnchor, SystemNoteMenuItem } from '@/features/travel/SystemNote';
import { useSystemNotes } from '@/features/travel/systemNotes';
import { useHydratedStore } from '@/lib/useHydratedStore';
import {
  DotlanMenuItem,
  JumpRangeMenuItem,
  MarkAreaMenuItem,
  ZkillMenuItem,
} from '../systemMenuItems';

export function SystemMoreMenu({ system }: { system: MapSystem }) {
  useHydratedStore(useSystemNotes);
  const hasNote = useSystemNotes((s) => s.value[system.id] !== undefined);
  const [noteOpen, setNoteOpen] = useState(false);
  const afterMenu = useOpenAfterMenu();
  return (
    <SystemNoteAnchor
      systemId={system.id}
      name={system.name}
      open={noteOpen}
      onOpenChange={setNoteOpen}
    >
      <HeaderMoreMenu onCloseAutoFocus={afterMenu.onCloseAutoFocus}>
        <MenuKindContext.Provider value="dropdown">
          {!hasNote && (
            <SystemNoteMenuItem
              systemId={system.id}
              onSelect={() => afterMenu.run(() => setNoteOpen(true), { keepFocus: true })}
            />
          )}
          <MarkAreaMenuItem systemId={system.id} />
          <JumpRangeMenuItem systemId={system.id} />
          <MenuSeparator />
          <ZkillMenuItem system={system} />
          <DotlanMenuItem system={system} />
        </MenuKindContext.Provider>
      </HeaderMoreMenu>
    </SystemNoteAnchor>
  );
}
