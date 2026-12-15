import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from './ConfirmDialog';

export function useDiscardGuard(dirty: boolean): {
  guard: (leave: () => void) => void;
  prompt: ReactNode;
} {
  const { t } = useTranslation();
  const [pending, setPending] = useState<{ leave: () => void } | null>(null);
  return {
    guard: (leave) => (dirty ? setPending({ leave }) : leave()),
    prompt: pending && (
      <ConfirmDialog
        open
        title={t('common.discardInputTitle')}
        body={t('common.discardInputBody')}
        actionLabel={t('common.discardInputConfirm')}
        cancelLabel={t('common.discardInputKeep')}
        closeOnBack={false}
        onConfirm={async () => pending.leave()}
        onClose={() => setPending(null)}
      />
    ),
  };
}
