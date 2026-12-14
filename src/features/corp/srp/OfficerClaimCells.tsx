import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { Button, Checkbox, IskInput, Tooltip } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { Pill } from '@/components/ui/Pill';
import { inlineLinkClassName, touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { claimOp } from '@/engine/fleets/lossOp';
import { cx } from '@/lib/cx';
import { formatIsk } from '@/lib/isk';
import { killZkillUrl } from '@/lib/zkillboard';
import type { SrpClaim } from '../srpClaimTypes';
import {
  approveBlockedReason,
  namedOp,
  ownClaimReason,
  type ClaimColumnsContext,
} from './claimColumnsContext';
import { claimBasisLine } from './srpClaimText';
import { amountText } from './srpQueue';

const STATE_TONE = {
  pending: 'warning',
  approved: 'warning',
  paid: 'success',
  rejected: 'danger',
} as const;

export function DecideTip({
  reason,
  children,
}: {
  reason: string | undefined;
  children: ReactElement<{ className?: string }>;
}) {
  return reason === undefined ? children : <Tooltip content={reason}>{children}</Tooltip>;
}

export function PendingDecisionButtons({
  claim,
  ctx,
  onDecide,
}: {
  claim: SrpClaim;
  ctx: ClaimColumnsContext;
  onDecide?: () => void;
}) {
  const own = ownClaimReason(claim, ctx);
  const approveReason = approveBlockedReason(claim, ctx);
  const decide = (action: (claim: SrpClaim) => void) => () => {
    onDecide?.();
    action(claim);
  };
  return (
    <>
      <DecideTip reason={own}>
        <Button
          aria-disabled={ctx.busy || own !== undefined || undefined}
          onClick={decide(ctx.onReject)}
        >
          {ctx.t('srp.officer.actions.reject')}
        </Button>
      </DecideTip>
      <DecideTip reason={approveReason}>
        <Button
          variant="success"
          aria-disabled={ctx.busy || approveReason !== undefined || undefined}
          onClick={decide(ctx.onApprove)}
        >
          {ctx.t('srp.officer.actions.approve')}
        </Button>
      </DecideTip>
    </>
  );
}

export function ClaimStatePill({ claim, ctx }: { claim: SrpClaim; ctx: ClaimColumnsContext }) {
  return <Pill tone={STATE_TONE[claim.state]}>{ctx.t(`srp.officer.states.${claim.state}`)}</Pill>;
}

export function ClaimFlags({ claim, ctx }: { claim: SrpClaim; ctx: ClaimColumnsContext }) {
  return (
    claim.doctrineCheck?.status === 'off-doctrine' && (
      <Pill tone="warning">{ctx.t('srp.doctrine.queueFlag')}</Pill>
    )
  );
}

export function OpFlagLine({ claim, ctx }: { claim: SrpClaim; ctx: ClaimColumnsContext }) {
  const flag = ctx.opFlag?.(claim);
  const op = namedOp(claim, ctx);
  if (!flag || !op) return null;
  return (
    <span className="block text-xs text-warning">
      {ctx.t(`fleets.integrations.srp.flag.${flag}`, { op: op.name })}
    </span>
  );
}

export function FleetOpCell({
  claim,
  ctx,
  stacked,
}: {
  claim: SrpClaim;
  ctx: ClaimColumnsContext;
  stacked?: boolean;
}) {
  const op = namedOp(claim, ctx);
  const untracked = claimOp(claim.fleetOp, ctx.trackedLoss?.(claim) ?? null) === 'untracked';
  return (
    <span className={cx('min-w-0 wrap-anywhere', stacked ? 'inline' : 'block')}>
      {op ? (
        <Link to={`/fleets/${op.id}`} className={entityLinkClassName()}>
          {op.name}
        </Link>
      ) : (
        !untracked && !stacked && <span className="text-text-faint">-</span>
      )}
      <OpFlagLine claim={claim} ctx={ctx} />
      {untracked && (
        <span className="block text-xs text-warning">
          {ctx.t('fleets.integrations.srp.untracked')}
        </span>
      )}
    </span>
  );
}

export function FleetOrFc({ claim }: { claim: SrpClaim }) {
  return claim.fleetOrFc ? (
    <span className="text-text-dim">{claim.fleetOrFc}</span>
  ) : (
    <span className="text-text-faint">-</span>
  );
}

export function Pilot({ claim, ctx }: { claim: SrpClaim; ctx: ClaimColumnsContext }) {
  return (
    <span className="block min-w-0">
      <span className="font-semibold wrap-anywhere">{claim.characterName}</span>
      <span className="block text-xs">
        {claim.killmailHash ? (
          <button
            type="button"
            aria-haspopup="dialog"
            className={inlineLinkClassName}
            onClick={() => ctx.onKillmail(claim)}
          >
            {ctx.t('srp.officer.killmailLink')}
          </button>
        ) : (
          <ExternalLink href={killZkillUrl(claim.killmailId)}>
            {ctx.t('srp.officer.killmailLink')}
          </ExternalLink>
        )}
      </span>
    </span>
  );
}

export function SelectBox({
  claim,
  ctx,
  show,
}: {
  claim: SrpClaim;
  ctx: ClaimColumnsContext;
  show: boolean;
}): ReactNode {
  if (!show) return null;
  const reason = ownClaimReason(claim, ctx);
  return (
    <DecideTip reason={reason}>
      <label className={touchCheckboxLabelClassName}>
        <Checkbox
          aria-label={ctx.t('srp.officer.actions.select', {
            pilot: claim.characterName,
            hull: ctx.names.hull(claim.hullTypeId),
          })}
          checked={ctx.selected.includes(claim.killmailId)}
          aria-disabled={reason !== undefined || undefined}
          onChange={() => reason === undefined && ctx.onToggle(claim.killmailId)}
        />
      </label>
    </DecideTip>
  );
}

export function TypeAmountField({
  claim,
  ctx,
  className,
}: {
  claim: SrpClaim;
  ctx: ClaimColumnsContext;
  className?: string;
}) {
  return (
    <IskInput
      value={amountText(claim, ctx.typed[claim.killmailId])}
      onChange={(text) => ctx.onType(claim.killmailId, text)}
      aria-label={ctx.t('srp.officer.amountFor', { pilot: claim.characterName })}
      placeholder={ctx.t('srp.officer.typeAmount')}
      className={className}
    />
  );
}

export function AmountCell({ claim, ctx }: { claim: SrpClaim; ctx: ClaimColumnsContext }) {
  const { t } = ctx;
  return (
    <span className="block text-right tabular-nums max-sm:text-left">
      <span className="font-semibold">
        {ctx.t('srp.officer.iskAmount', { isk: formatIsk(claim.amount ?? 0) })}
      </span>
      {claim.computedAmount !== undefined && claim.overrideByName ? (
        <span className="block text-xs text-text-dim">
          {claim.computedAmount !== null && (
            <>
              <span className="line-through">{formatIsk(claim.computedAmount)}</span>{' '}
            </>
          )}
          {t(
            claim.amountSource === 'typed'
              ? 'srp.officer.amountTyped'
              : 'srp.officer.amountChanged',
            {
              name: claim.overrideByName,
            }
          )}
        </span>
      ) : (
        <span className="block text-xs text-text-dim">{claimBasisLine(t, claim)}</span>
      )}
    </span>
  );
}

export function PendingAmount({ claim, ctx }: { claim: SrpClaim; ctx: ClaimColumnsContext }) {
  if (claim.amount !== null) return <AmountCell claim={claim} ctx={ctx} />;
  return <AmountInput claim={claim} ctx={ctx} />;
}

export function AmountInput({ claim, ctx }: { claim: SrpClaim; ctx: ClaimColumnsContext }) {
  const note = claimBasisLine(ctx.t, claim);
  return (
    <span className="block space-y-1">
      <TypeAmountField claim={claim} ctx={ctx} />
      {note && <span className="block text-xs text-warning">{note}</span>}
    </span>
  );
}

export function ApproveReject({
  claim,
  ctx,
  className,
}: {
  claim: SrpClaim;
  ctx: ClaimColumnsContext;
  className?: string;
}) {
  const own = ownClaimReason(claim, ctx);
  const approveReason = approveBlockedReason(claim, ctx);
  const blocked = ctx.busy || approveReason !== undefined;
  return (
    <>
      <DecideTip reason={approveReason}>
        <Button
          size="sm"
          variant="success"
          className={className}
          aria-disabled={blocked || undefined}
          onClick={() => ctx.onApprove(claim)}
        >
          {ctx.t('srp.officer.actions.approve')}
        </Button>
      </DecideTip>
      <DecideTip reason={own}>
        <Button
          size="sm"
          className={className}
          aria-disabled={ctx.busy || own !== undefined || undefined}
          onClick={() => ctx.onReject(claim)}
        >
          {ctx.t('srp.officer.actions.reject')}
        </Button>
      </DecideTip>
    </>
  );
}

export function CopyAmount({
  claim,
  ctx,
  wide,
}: {
  claim: SrpClaim;
  ctx: ClaimColumnsContext;
  wide?: boolean;
}) {
  const copied = ctx.copiedId === claim.killmailId;
  const { t } = ctx;
  return (
    <Button
      size="sm"
      aria-label={t('srp.officer.actions.copyLabel', {
        isk: formatIsk(claim.amount ?? 0),
        pilot: claim.characterName,
      })}
      className="shrink-0"
      onClick={() => ctx.onCopy(claim)}
    >
      {copied ? (
        <Icon.Done size={Icon.ICON_SIZE.sm} />
      ) : (
        <Icon.CopyToClipboard size={Icon.ICON_SIZE.sm} />
      )}
      {t(
        copied
          ? 'srp.officer.actions.copied'
          : wide
            ? 'srp.officer.actions.copyAmount'
            : 'srp.officer.actions.copy'
      )}
    </Button>
  );
}

export function ButtonPair({ children }: { children: ReactNode }) {
  return (
    <span className="grid grid-cols-2 gap-2 [&>button]:w-full [&>button]:px-2 [&>button]:whitespace-nowrap">
      {children}
    </span>
  );
}
