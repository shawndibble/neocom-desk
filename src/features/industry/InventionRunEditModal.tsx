import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import * as Icon from '@/components/ui/icons';
import { db, type ProductionRunRecord } from '@/db';
import { scheduleSync } from '@/sync';
import { inventionRunFields, inventionRunInput, type InventionRunInput } from './inventionRunLog';
import { InventionRunEditForm } from './InventionRunForm';
import { useRunDelete } from './useRunDelete';

export function InventionRunEditModal({
  run,
  onClose,
}: {
  run: ProductionRunRecord | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const [dirty, setDirty] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const runDelete = useRunDelete();
  const invention = run?.invention;

  async function save(input: InventionRunInput) {
    if (!run || !invention) return;
    setSaveFailed(false);
    try {
      await db.productionRuns.put({
        ...run,
        ...inventionRunFields(input, invention),
        updatedAt: Date.now(),
      });
    } catch {
      setSaveFailed(true);
      return;
    }
    scheduleSync(run.characterId, { collections: ['productionRuns'] });
    setDirty(false);
    onClose();
  }

  return (
    <>
      <Modal
        open={run !== undefined}
        onClose={onClose}
        title={t('industry.inventionRuns.editTitle')}
        dirty={dirty}
        footer={
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" type="submit" form={formId}>
              {t('industry.inventionRuns.save')}
            </Button>
          </DialogFooter>
        }
      >
        {run && invention && (
          <div className="space-y-4">
            <InventionRunEditForm
              key={run.id}
              formId={formId}
              initial={inventionRunInput({ ...run, invention })}
              onSubmit={(input) => void save(input)}
              onDirtyChange={setDirty}
            />
            {saveFailed && <InlineError>{t('industry.productionRunSaveError')}</InlineError>}
            <Button
              variant="danger"
              onClick={() => {
                runDelete.confirmDeleteRun(run.characterId, run.id);
                onClose();
              }}
            >
              <Icon.Close /> {t('industry.inventionRuns.delete')}
            </Button>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={runDelete.deletingRunId !== null}
        title={t('industry.inventionRuns.delete')}
        body={t('industry.inventionRuns.deleteConfirm')}
        actionLabel={t('industry.inventionRuns.delete')}
        onConfirm={runDelete.deleteRun}
        onClose={runDelete.cancelDeleteRun}
      />
    </>
  );
}
