import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IskInput } from '@/components/ui';
import { Pill, type PillTone } from '@/components/ui/Pill';
import { claimFlags, type LossClaim, type LossClaimState } from '@/engine/fleets/reimbursement';
import type { FleetOp } from '@/engine/fleets/types';
import { cx } from '@/lib/cx';
import { formatIsk } from '@/lib/isk';
import { RejectClaimDialog } from './RejectClaimDialog';
import type { ClaimDecision } from './useClaimDecision';

const STATE_TONE: Record<LossClaimState, PillTone> = {
  pending: 'warning',
  approved: 'accent',
  rejected: 'danger',
  paid: 'success',
};

export function ClaimState({ claim }: { claim: LossClaim }) {
  const { t } = useTranslation();
  return (
    <Pill tone={STATE_TONE[claim.state]}>{t(`fleets.reimbursement.state.${claim.state}`)}</Pill>
  );
}

export function ClaimReason({ claim, className }: { claim: LossClaim; className?: string }) {
  const { t } = useTranslation();
  return claim.state === 'rejected' && claim.reason !== null ? (
    <span className={cx('min-w-0 text-xs break-words', className)}>
      {t('fleets.reimbursement.claim.because', { reason: claim.reason })}
    </span>
  ) : null;
}

export function ClaimMarks({
  op,
  claim,
  creator,
  now,
}: {
  op: FleetOp;
  claim: LossClaim;
  creator: boolean;
  now: number;
}) {
  const { t } = useTranslation();
  const flags = creator ? claimFlags(op, claim, now) : [];
  if (!claim.addedByCreator && flags.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {claim.addedByCreator && (
        <Pill tone="accent">
          {t(creator ? 'fleets.reimbursement.addedByYou' : 'fleets.reimbursement.addedByOrganiser')}
        </Pill>
      )}
      {flags.map((flag) => (
        <Pill key={flag} tone="warning">
          {t(`fleets.reimbursement.flag.${flag}`)}
        </Pill>
      ))}
    </span>
  );
}

export function SuggestionNote({ decision }: { decision: ClaimDecision }) {
  const { t } = useTranslation();
  const { suggestion, doctrine } = decision;
  const note = () => {
    if (suggestion?.kind === 'amount') {
      return t(
        suggestion.capped
          ? 'fleets.reimbursement.claim.suggestedCapped'
          : 'fleets.reimbursement.claim.suggested',
        { isk: formatIsk(suggestion.isk) }
      );
    }
    if (suggestion?.kind === 'decide') {
      return suggestion.isk === null
        ? t('fleets.reimbursement.claim.yourCall')
        : t('fleets.reimbursement.claim.yourCallHint', { isk: formatIsk(suggestion.isk) });
    }
    if (suggestion?.kind === 'not-covered') {
      return t(
        suggestion.offDoctrine
          ? 'fleets.reimbursement.claim.offDoctrine'
          : 'fleets.reimbursement.claim.notCovered'
      );
    }
    if (suggestion?.kind === 'checking') {
      return t(
        doctrine.failed
          ? 'fleets.reimbursement.claim.fitUnchecked'
          : 'fleets.reimbursement.claim.checkingFit'
      );
    }
    return t('fleets.reimbursement.claim.enterAmount');
  };
  return <span className="text-xs text-text-dim">{note()}</span>;
}

export function ClaimAmountInput({
  claim,
  decision,
}: {
  claim: LossClaim;
  decision: ClaimDecision;
}) {
  const { t } = useTranslation();
  return (
    <IskInput
      size="sm"
      className="w-28 sm:w-36"
      aria-label={t('fleets.reimbursement.claim.amountFor', { name: claim.name })}
      value={decision.amount}
      onChange={decision.setAmount}
    />
  );
}

export function ClaimButtons({ claim, decision }: { claim: LossClaim; decision: ClaimDecision }) {
  const { t } = useTranslation();
  const [rejecting, setRejecting] = useState(false);
  const named = (key: string) => t(`fleets.reimbursement.claim.${key}`, { name: claim.name });
  if (decision.deciding) {
    return (
      <>
        <Button
          size="sm"
          variant="success"
          aria-label={named('approveNamed')}
          aria-disabled={!decision.ready || undefined}
          onClick={decision.approve}
        >
          {claim.state === 'approved'
            ? t('fleets.reimbursement.claim.saveAmount')
            : t('fleets.reimbursement.claim.approve')}
        </Button>
        <Button size="sm" aria-label={named('rejectNamed')} onClick={() => setRejecting(true)}>
          {t('fleets.reimbursement.claim.reject')}
        </Button>
        {decision.editing && (
          <Button size="sm" variant="ghost" onClick={decision.cancel}>
            {t('common.cancel')}
          </Button>
        )}
        {rejecting && (
          <RejectClaimDialog
            name={claim.name}
            previous={claim.reason}
            onClose={() => setRejecting(false)}
            onReject={decision.reject}
          />
        )}
      </>
    );
  }
  if (claim.state === 'paid') {
    return (
      <Button size="sm" aria-label={named('undoPaidNamed')} onClick={() => decision.setPaid(false)}>
        {t('fleets.reimbursement.claim.undoPaid')}
      </Button>
    );
  }
  return (
    <>
      {claim.state === 'approved' && (
        <Button
          size="sm"
          variant="success"
          aria-label={named('markPaidNamed')}
          onClick={() => decision.setPaid(true)}
        >
          {t('fleets.reimbursement.claim.markPaid')}
        </Button>
      )}
      <Button size="sm" aria-label={named('editNamed')} onClick={decision.edit}>
        {t('fleets.reimbursement.claim.edit')}
      </Button>
    </>
  );
}
