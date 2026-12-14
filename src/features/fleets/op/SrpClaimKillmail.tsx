import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { buttonClassName } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { ClaimStatePill } from '@/features/corp/srp/MemberClaimsList';
import { DoctrineCheckView } from '@/features/corp/srp/DoctrineCheckView';
import { basisText } from '@/features/corp/srp/srpClaimText';
import { AppraisalComparison, HullFitRows } from '@/features/corp/srp/srpKillmailParts';
import { useClaimValues } from '@/features/corp/srp/useClaimValues';
import { SrpKillmailDialog } from '@/features/corp/srp/SrpKillmailDialog';
import type { MemberClaim } from '@/features/corp/srp/srpMemberModel';
import type { SrpClaim } from '@/features/corp/srpClaimTypes';
import type { SrpClaimValues } from '@/features/corp/srpTypes';
import { formatIsk } from '@/lib/isk';

export function RejectionReason({ claim }: { claim: SrpClaim | MemberClaim }) {
  const { t } = useTranslation();
  return claim.state === 'rejected' && claim.rejectionReason ? (
    <span className="min-w-0 text-xs break-words">
      {t('fleets.reimbursement.claim.because', { reason: claim.rejectionReason })}
    </span>
  ) : null;
}

function SrpPays({ claim }: { claim: SrpClaim | MemberClaim }) {
  const { t } = useTranslation();
  const suggested = 'suggested' in claim ? claim.suggested : null;
  const isk = claim.amount ?? suggested?.isk ?? null;
  const basis = claim.basis ?? suggested?.basis;
  if (isk === null) {
    return <p className="text-text-dim">{t('srpMember.claims.officerWillSet')}</p>;
  }
  return (
    <div>
      <p className={eyebrowClassName}>
        {t(claim.amount === null ? 'fleets.summary.srpSuggests' : 'srpKillmail.pays')}
      </p>
      <p className="text-xl font-semibold tabular-nums">
        {t('communities.payouts.isk', { isk: formatIsk(isk) })}
      </p>
      {basis && <p className="text-xs text-text-dim">{basisText(t, basis)}</p>}
    </div>
  );
}

function OfficerValues({
  killmailId,
  loadValues,
}: {
  killmailId: number;
  loadValues: (killmailId: number) => Promise<SrpClaimValues>;
}) {
  const values = useClaimValues(killmailId, loadValues);
  return (
    <>
      <AppraisalComparison values={values} />
      {typeof values === 'object' && (
        <dl>
          <HullFitRows hullValue={values.hullValue} fitValue={values.fitValue} />
        </dl>
      )}
    </>
  );
}

export function SrpClaimKillmail({
  claim,
  killmailHash,
  hullName,
  officer,
  loadValues,
  onClose,
}: {
  claim: SrpClaim | MemberClaim;
  killmailHash: string;
  hullName: string;
  officer: boolean;
  loadValues: (killmailId: number) => Promise<SrpClaimValues>;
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
        <Link to={officer ? '/corp/srp' : '/srp'} className={buttonClassName({})}>
          {t(officer ? 'fleets.reimbursement.corpLink' : 'fleets.summary.openSrp')}
        </Link>
      }
      summary={
        <div className="grid gap-4 text-sm md:grid-cols-2">
          <div className="space-y-2">
            <p className="flex flex-wrap items-baseline gap-2">
              <ClaimStatePill state={claim.state} />
              <RejectionReason claim={claim} />
            </p>
            <SrpPays claim={claim} />
            {officer && <OfficerValues killmailId={claim.killmailId} loadValues={loadValues} />}
          </div>
          <DoctrineCheckView check={claim.doctrineCheck} audience={officer ? 'officer' : 'pilot'} />
        </div>
      }
    />
  );
}
