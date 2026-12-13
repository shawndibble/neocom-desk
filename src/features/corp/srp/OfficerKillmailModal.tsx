import { Button } from '@/components/ui';
import { formatIsk } from '@/lib/isk';
import type { SrpClaimValues } from '../srpTypes';
import type { SrpClaim } from '../srpClaimTypes';
import {
  approveBlockedReason,
  ownClaimReason,
  type ClaimColumnsContext,
} from './claimColumnsContext';
import { DoctrineCheckView } from './DoctrineCheckView';
import { DecideTip } from './OfficerClaimCells';
import { SrpKillmailDialog } from './SrpKillmailDialog';
import { AppraisalComparison } from './srpKillmailParts';
import { useClaimValues } from './useClaimValues';

export function OfficerKillmailModal({
  claim,
  ctx,
  loadValues,
  onClose,
}: {
  claim: SrpClaim & { killmailHash: string };
  ctx: ClaimColumnsContext;
  loadValues: (killmailId: number) => Promise<SrpClaimValues>;
  onClose: () => void;
}) {
  const { t } = ctx;
  const values = useClaimValues(claim.killmailId, loadValues);
  const own = ownClaimReason(claim, ctx);
  const approveReason = approveBlockedReason(claim, ctx);
  const decide = (action: (claim: SrpClaim) => void) => () => {
    onClose();
    action(claim);
  };
  return (
    <SrpKillmailDialog
      killmailId={claim.killmailId}
      killmailHash={claim.killmailHash}
      check={claim.doctrineCheck}
      onClose={onClose}
      actions={
        claim.state === 'pending' && (
          <>
            <DecideTip reason={own}>
              <Button
                aria-disabled={ctx.busy || own !== undefined || undefined}
                onClick={ctx.busy || own !== undefined ? undefined : decide(ctx.onReject)}
              >
                {t('srp.officer.actions.reject')}
              </Button>
            </DecideTip>
            <DecideTip reason={approveReason}>
              <Button
                variant="success"
                aria-disabled={ctx.busy || approveReason !== undefined || undefined}
                onClick={
                  ctx.busy || approveReason !== undefined ? undefined : decide(ctx.onApprove)
                }
              >
                {t('srp.officer.actions.approve')}
              </Button>
            </DecideTip>
          </>
        )
      }
      summary={
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <AppraisalComparison values={values} />
            {claim.amount !== null && (
              <p className="flex items-baseline gap-2 text-sm tabular-nums">
                <span className="text-text-dim">{t('srpKillmail.claimed')}</span>
                <span className="ml-auto font-semibold">{formatIsk(claim.amount)}</span>
              </p>
            )}
          </div>
          <DoctrineCheckView check={claim.doctrineCheck} audience="officer" />
        </div>
      }
    />
  );
}
