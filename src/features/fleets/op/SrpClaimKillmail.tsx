import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { ClaimStatePill } from '@/features/corp/srp/MemberClaimsList';
import { DoctrineCheckView } from '@/features/corp/srp/DoctrineCheckView';
import { SrpKillmailDialog } from '@/features/corp/srp/SrpKillmailDialog';
import type { MemberClaim } from '@/features/corp/srp/srpMemberModel';
import type { SrpClaim } from '@/features/corp/srpClaimTypes';
import { formatIsk } from '@/lib/isk';

export function RejectionReason({ claim }: { claim: SrpClaim | MemberClaim }) {
  const { t } = useTranslation();
  return claim.state === 'rejected' && claim.rejectionReason ? (
    <span className="min-w-0 text-xs break-words">
      {t('fleets.reimbursement.claim.because', { reason: claim.rejectionReason })}
    </span>
  ) : null;
}

export function SrpClaimKillmail({
  claim,
  killmailHash,
  hullName,
  officer,
  onClose,
}: {
  claim: SrpClaim | MemberClaim;
  killmailHash: string;
  hullName: string;
  officer: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <SrpKillmailDialog
      killmailId={claim.killmailId}
      killmailHash={killmailHash}
      hullName={hullName}
      check={claim.doctrineCheck}
      onClose={onClose}
      actions={
        <Link to={officer ? '/corp/srp' : '/srp'} className={inlineLinkClassName}>
          {t(officer ? 'fleets.reimbursement.corpLink' : 'fleets.summary.openSrp')}
        </Link>
      }
      summary={
        <div className="space-y-2 text-sm">
          <p className="flex flex-wrap items-baseline gap-2">
            <ClaimStatePill state={claim.state} />
            <RejectionReason claim={claim} />
            {claim.amount !== null && (
              <span className="ml-auto font-semibold tabular-nums">{formatIsk(claim.amount)}</span>
            )}
          </p>
          <DoctrineCheckView check={claim.doctrineCheck} audience={officer ? 'officer' : 'pilot'} />
        </div>
      }
    />
  );
}
