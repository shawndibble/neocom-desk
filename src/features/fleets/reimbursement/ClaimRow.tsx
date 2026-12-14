import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import type { ShareLink } from '@/engine/communities/fleetShareWallet';
import type { LossClaim, LossDecision } from '@/engine/fleets/reimbursement';
import type { FleetOp } from '@/engine/fleets/types';
import { PayoutShareActions } from '@/features/communities/PayoutShareActions';
import { ShareLinkLine } from '@/features/communities/ShareWalletLine';
import { formatIsk } from '@/lib/isk';
import { useTimeZone } from '@/lib/timeFormat';
import { formatTimeOfDay } from '@/lib/timestamp';
import { useIsPhone } from '@/lib/useIsPhone';
import { cx } from '@/lib/cx';
import { PilotName } from '../op/parts';
import { formatOpStart } from '../opText';
import { ClaimDialog } from './ClaimDialog';
import {
  ClaimAmountInput,
  ClaimButtons,
  ClaimMarks,
  ClaimReason,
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
  const phone = useIsPhone();
  const decision = useClaimDecision(op, claim, decide, open);
  const owed = claim.state === 'approved' || claim.state === 'paid';
  const showsAmount = owed && !decision.editing;
  return (
    <li className="flex flex-col gap-1.5 py-2 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-x-4 md:gap-y-1">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <PilotName characterId={claim.characterId} name={claim.name} />
        <span className="ml-auto md:ml-0">
          <ClaimState claim={claim} />
        </span>
        <ClaimReason claim={claim} className="max-md:order-last max-md:basis-full" />
        <ClaimMarks op={op} claim={claim} creator={creator} now={now} />
      </div>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-dim md:col-span-2 md:row-start-2">
        <Button
          size="sm"
          aria-label={t('fleets.reimbursement.claim.openKillmail', {
            ship: shipName,
            name: claim.name,
          })}
          onClick={onOpen}
        >
          {t('fleets.reimbursement.claim.killmail', { ship: shipName })}
        </Button>
        <span>
          {phone
            ? formatTimeOfDay(new Date(claim.killedAt), zone)
            : formatOpStart(claim.killedAt, zone, t)}
        </span>
        <span className="tabular-nums">
          {claim.valueIsk === null
            ? t('fleets.reimbursement.claim.noValue')
            : t('fleets.reimbursement.claim.lost', { isk: formatIsk(claim.valueIsk) })}
        </span>
        {creator && decision.deciding && <SuggestionNote decision={decision} />}
        {creator && owed && link && <ShareLinkLine link={link} />}
      </p>
      {(creator || showsAmount) && (
        <div className="flex flex-wrap items-center gap-2 md:col-start-2 md:row-start-1 md:justify-end">
          {showsAmount && (
            <span
              className={cx(
                'mr-auto text-sm font-semibold tabular-nums md:mr-0',
                creator && claim.state === 'approved' && 'max-md:basis-full'
              )}
            >
              {t('communities.payouts.isk', { isk: formatIsk(claim.amountIsk ?? 0) })}
            </span>
          )}
          {creator && decision.deciding && <ClaimAmountInput claim={claim} decision={decision} />}
          {creator && <ClaimButtons claim={claim} decision={decision} />}
          {creator && claim.state === 'approved' && !decision.editing && (
            <PayoutShareActions
              characterId={claim.characterId}
              pilotName={claim.name}
              isk={claim.amountIsk ?? 0}
              collapse="all"
            />
          )}
        </div>
      )}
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
