import { useRef, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui';
import { COARSE_POINTER_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import type { StartHull } from '@/engine/fittings/hullCatalogue';
import { FittingStartScreen } from './FittingStartScreen';

type StartScreenProps = ComponentProps<typeof FittingStartScreen>;

interface FittingLibraryDialogsProps {
  open: boolean;
  onClose: () => void;
  workspace: StartScreenProps['workspace'];
  catalogue: StartScreenProps['catalogue'];
  characterId: StartScreenProps['characterId'];
  inGameKey: StartScreenProps['inGameKey'];
  isPhone: boolean;
  onStartHull: (hull: StartHull) => void;
}

export function FittingLibraryDialogs({
  open,
  onClose,
  workspace,
  catalogue,
  characterId,
  inGameKey,
  isPhone,
  onStartHull,
}: FittingLibraryDialogsProps) {
  const { t } = useTranslation();
  const searchRef = useRef<HTMLInputElement>(null);
  const coarse = useMediaQuery(COARSE_POINTER_QUERY);
  return (
    <Modal
      initialFocusRef={coarse ? undefined : searchRef}
      open={open}
      onClose={onClose}
      title={t('fittings.header.libraryTitle')}
      placement={isPhone ? 'sheet' : 'page'}
    >
      {open && (
        <FittingStartScreen
          variant="dialog"
          preview
          importInline
          searchRef={searchRef}
          workspace={workspace}
          catalogue={catalogue}
          characterId={characterId}
          inGameKey={inGameKey}
          onStartHull={onStartHull}
          onOpened={onClose}
        />
      )}
    </Modal>
  );
}
