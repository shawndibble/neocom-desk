import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Fields, Modal, TextArea } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { REIMBURSEMENT_LIMITS } from '@/engine/fleets/reimbursement';

export function RejectClaimDialog({
  name,
  previous,
  onClose,
  onReject,
}: {
  name: string;
  previous: string | null;
  onClose: () => void;
  onReject: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState(previous ?? '');
  const ready = reason.trim() !== '';
  return (
    <Modal
      open
      onClose={onClose}
      title={t('fleets.reimbursement.claim.rejectTitle', { name })}
      dirty={reason !== (previous ?? '')}
      footer={
        <DialogFooter>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            aria-disabled={!ready || undefined}
            onClick={() => {
              if (!ready) return;
              onReject(reason.trim());
              onClose();
            }}
          >
            {t('fleets.reimbursement.claim.reject')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="p-4">
        <Fields variant="stacked">
          <Field label={t('fleets.reimbursement.claim.reason')} htmlFor="reject-reason">
            <TextArea
              id="reject-reason"
              rows={3}
              maxLength={REIMBURSEMENT_LIMITS.reason}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </Fields>
      </div>
    </Modal>
  );
}
