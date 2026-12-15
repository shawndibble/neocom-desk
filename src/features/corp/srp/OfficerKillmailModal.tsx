import { formatIsk } from '@/lib/isk';
import type { SrpClaimValues } from '../srpTypes';
import type { SrpClaim } from '../srpClaimTypes';
import type { ClaimColumnsContext } from './claimColumnsContext';
import { DoctrineCheckView } from './DoctrineCheckView';
import { OpFlagLine, PendingDecisionButtons, TypeAmountField } from './OfficerClaimCells';
import { SrpKillmailDialog } from './SrpKillmailDialog';
import { AppraisalComparison, HullFitRows } from './srpKillmailParts';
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
  return (
    <SrpKillmailDialog
      killmailId={claim.killmailId}
      killmailHash={claim.killmailHash}
      hullName={ctx.names.hull(claim.hullTypeId)}
      check={claim.doctrineCheck}
      onClose={onClose}
      actions={
        claim.state === 'pending' && (
          <PendingDecisionButtons claim={claim} ctx={ctx} onDecide={onClose} />
        )
      }
      summary={
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <OpFlagLine claim={claim} ctx={ctx} />
            <AppraisalComparison values={values} />
            {typeof values === 'object' && (
              <dl>
                <HullFitRows hullValue={values.hullValue} fitValue={values.fitValue} />
              </dl>
            )}
            {claim.state === 'pending' && claim.amount === null ? (
              <TypeAmountField claim={claim} ctx={ctx} />
            ) : null}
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
