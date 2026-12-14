import { useTranslation } from 'react-i18next';
import { ValueList, ValueRow } from '@/components/ui';
import type { LossClaim } from '@/engine/fleets/reimbursement';
import type { FleetOp } from '@/engine/fleets/types';
import { DoctrineCheckView } from '@/features/corp/srp/DoctrineCheckView';
import { SrpKillmailDialog } from '@/features/corp/srp/SrpKillmailDialog';
import { formatIsk } from '@/lib/isk';
import { PilotName } from '../op/parts';
import {
  ClaimAmountInput,
  ClaimButtons,
  ClaimMarks,
  ClaimReason,
  ClaimState,
  SuggestionNote,
} from './ClaimParts';
import type { ClaimDecision } from './useClaimDecision';

export function ClaimDialog({
  op,
  claim,
  decision,
  creator,
  now,
  shipName,
  onClose,
}: {
  op: FleetOp;
  claim: LossClaim;
  decision: ClaimDecision;
  creator: boolean;
  now: number;
  shipName: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const isk = (value: number) => t('communities.payouts.isk', { isk: formatIsk(value) });
  return (
    <SrpKillmailDialog
      killmailId={claim.killmailId}
      killmailHash={claim.killmailHash}
      hullName={shipName}
      check={decision.doctrine.check}
      onClose={onClose}
      actions={creator && <ClaimButtons claim={claim} decision={decision} />}
      summary={
        <div className="grid gap-4 text-sm md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <PilotName characterId={claim.characterId} name={claim.name} />
              <span className="flex flex-wrap items-baseline gap-2">
                <ClaimState claim={claim} />
                <ClaimReason claim={claim} />
              </span>
            </div>
            <ClaimMarks op={op} claim={claim} creator={creator} now={now} />
            <ValueList>
              {claim.valueIsk !== null && (
                <ValueRow
                  label={t('srpKillmail.killmailValue')}
                  value={formatIsk(claim.valueIsk)}
                />
              )}
              {claim.appraisalIsk != null && (
                <ValueRow
                  label={t('fleets.reimbursement.claim.appraisal')}
                  value={formatIsk(claim.appraisalIsk)}
                />
              )}
            </ValueList>
            {creator && decision.deciding ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SuggestionNote decision={decision} />
                <ClaimAmountInput claim={claim} decision={decision} />
              </div>
            ) : (
              claim.amountIsk !== null && (
                <p className="text-right font-semibold tabular-nums">{isk(claim.amountIsk)}</p>
              )
            )}
          </div>
          <DoctrineCheckView
            check={decision.doctrine.check}
            audience={creator ? 'officer' : 'pilot'}
          />
        </div>
      }
    />
  );
}
