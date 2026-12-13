import { useTranslation } from 'react-i18next';
import { textActionClassName } from '@/components/ui';
import type { ShareLink } from '@/engine/communities/fleetShareWallet';
import type { LossClaim, LossDecision } from '@/engine/fleets/reimbursement';
import type { FleetOp } from '@/engine/fleets/types';
import { PayoutShareActions } from '@/features/communities/PayoutShareActions';
import { ShareLinkLine } from '@/features/communities/ShareWalletLine';
import { formatIsk } from '@/lib/isk';
import { useTimeZone } from '@/lib/timeFormat';
import { PilotName } from '../op/parts';
import { formatOpStart } from '../opText';
import { ClaimDialog } from './ClaimDialog';
import {
  ClaimAmountInput,
  ClaimButtons,
  ClaimMarks,
  ClaimState,
  SuggestionNote,
} from './ClaimParts';
import { useClaimDecision } from './useClaimDecision';

export function ClaimRow({
  op,
  claim,
  creator,
  now,
  shipName,
  link,
  decide,
  open,
  onOpen,
  onClose,
}: {
  op: FleetOp;
  claim: LossClaim;
  creator: boolean;
  now: number;
  shipName: string;
  link: ShareLink | undefined;
  decide: (decision: LossDecision) => void;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const decision = useClaimDecision(op, claim, decide, open);
  const owed = claim.state === 'approved' || claim.state === 'paid';
  return (
    <li className="flex flex-col gap-2 py-3 md:flex-row md:items-start md:justify-between md:gap-4">
      <div className="min-w-0 space-y-1">
        <PilotName characterId={claim.characterId} name={claim.name} />
        <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-text-dim">
          <button
            type="button"
            className={textActionClassName()}
            aria-label={t('fleets.reimbursement.claim.openKillmail', {
              ship: shipName,
              name: claim.name,
            })}
            onClick={onOpen}
          >
            {shipName}
          </button>
          <span>{formatOpStart(claim.killedAt, zone, t)}</span>
          <span className="tabular-nums">
            {claim.valueIsk === null
              ? t('fleets.reimbursement.claim.noValue')
              : t('fleets.reimbursement.claim.lost', { isk: formatIsk(claim.valueIsk) })}
          </span>
        </p>
        <ClaimMarks op={op} claim={claim} creator={creator} now={now} />
      </div>
      <div className="flex min-w-0 flex-col items-end gap-1.5 text-right md:max-w-md">
        <ClaimState claim={claim} />
        {owed && !decision.editing && (
          <p className="tabular-nums">
            {t('communities.payouts.isk', { isk: formatIsk(claim.amountIsk ?? 0) })}
          </p>
        )}
        {creator && owed && link && (
          <p className="text-xs text-text-dim">
            <ShareLinkLine link={link} />
          </p>
        )}
        {creator && decision.deciding && <SuggestionNote decision={decision} />}
        {creator && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {decision.deciding && <ClaimAmountInput claim={claim} decision={decision} />}
            <ClaimButtons claim={claim} decision={decision} />
            {claim.state === 'approved' && !decision.editing && (
              <PayoutShareActions
                characterId={claim.characterId}
                pilotName={claim.name}
                isk={claim.amountIsk ?? 0}
              />
            )}
          </div>
        )}
      </div>
      {open && (
        <ClaimDialog
          op={op}
          claim={claim}
          decision={decision}
          creator={creator}
          now={now}
          shipName={shipName}
          onClose={onClose}
        />
      )}
    </li>
  );
}
