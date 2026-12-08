import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui';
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
  return (
    <Modal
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
