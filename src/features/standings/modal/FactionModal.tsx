import { useTranslation } from 'react-i18next';
import { EmptyState, LoadFailedState, Modal, Spinner } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { useIsPhone } from '@/lib/useIsPhone';
import NpcInfoView from './NpcInfoView';
import { useFactionFacts } from './useNpcInfo';

export default function FactionModal({
  id,
  onClose,
  onBack,
}: {
  id: number;
  onClose: () => void;
  onBack?: () => void;
}) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const load = useFactionFacts(id);
  const facts = load.data;
  return (
    <Modal
      open
      onClose={onClose}
      title={
        <span className="flex flex-wrap items-center gap-2">
          {facts?.name ?? t('publicInfo.title')}
          <Pill>{t('publicInfo.npc.kind.faction')}</Pill>
        </span>
      }
      placement={isPhone ? 'sheet-full' : 'medium'}
      closeOnBack={false}
      onBack={onBack}
    >
      {load.status === 'failed' ? (
        <LoadFailedState title={t('publicInfo.factionState.loadFailed')} onRetry={load.retry} />
      ) : load.status !== 'ready' ? (
        <Spinner label={t('publicInfo.factionState.loading')} />
      ) : !facts ? (
        <EmptyState
          title={t('publicInfo.factionState.unknown')}
          hint={t('publicInfo.factionState.unknownHint')}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {facts.description && (
            <p className="text-sm whitespace-pre-line text-text-dim">{facts.description}</p>
          )}
          <NpcInfoView kind="faction" id={id} />
        </div>
      )}
    </Modal>
  );
}
