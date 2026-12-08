import { useTranslation } from 'react-i18next';
import { useTouchContext } from '@/lib/useMediaQuery';
import { Modal } from '@/components/ui';
import { FittingLoadCard } from './FittingLoadCard';
import type { FittingLibrarySource } from './useFittingPicker';

export function ImportFittingCard({
  workspace,
  onOpened,
}: {
  workspace: FittingLibrarySource;
  onOpened?: () => void;
}) {
  const { t } = useTranslation();
  const context = useTouchContext();
  return (
    <div className="space-y-3">
      <p className="text-xs text-text-dim">{t('fittings.start.importHint', { context })}</p>
      <FittingLoadCard
        bare
        onLoad={workspace.loadFromInput}
        lastLoad={workspace.lastLoad}
        shareError={workspace.shareError}
        tooLargeToShare={workspace.tooLargeToShare}
        onLoadFittingXmlDocument={workspace.loadFittingXmlDocument}
        onOpenLoaded={async (loaded) => {
          await workspace.openLoaded(loaded);
          onOpened?.();
        }}
      />
    </div>
  );
}

export function ImportFittingDialog({
  open,
  onClose,
  workspace,
  onOpened,
}: {
  open: boolean;
  onClose: () => void;
  workspace: FittingLibrarySource;
  onOpened?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={t('fittings.start.importButton')}>
      <ImportFittingCard workspace={workspace} onOpened={onOpened} />
    </Modal>
  );
}
