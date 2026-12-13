import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { guarded } from '@/app/routeChunks';
import { Modal } from '@/components/ui';
import { useFleetCommand } from './fleetCommandStore';

const FleetOpDialog = lazy(() =>
  guarded(() => import('./FleetOpDialog')).then((m) => ({ default: m.FleetOpDialog }))
);
const StandingNote = lazy(() =>
  guarded(() => import('./op/StandingNote')).then((m) => ({ default: m.StandingNote }))
);
const TrackFleetDialog = lazy(() =>
  guarded(() => import('./TrackFleetDialog')).then((m) => ({ default: m.TrackFleetDialog }))
);

export function FleetCommandHost() {
  const command = useFleetCommand((state) => state.command);
  const clear = useFleetCommand((state) => state.clear);
  const navigate = useNavigate();
  const { t } = useTranslation();
  if (command === null) return null;
  const open = (opId: string) => {
    clear();
    void navigate(`/fleets/${opId}`);
  };
  return (
    <Suspense fallback={null}>
      {command.kind === 'note' ? (
        <Modal
          open
          onClose={clear}
          title={t('fleets.integrations.noteTitle', { name: command.name })}
        >
          <StandingNote
            pilot={{ characterId: command.characterId, name: command.name, eft: null }}
            onClose={clear}
          />
        </Modal>
      ) : command.kind === 'new' ? (
        <FleetOpDialog open onClose={clear} initial={command.initial} onSaved={open} />
      ) : (
        <TrackFleetDialog open onClose={clear} onStarted={open} />
      )}
    </Suspense>
  );
}
