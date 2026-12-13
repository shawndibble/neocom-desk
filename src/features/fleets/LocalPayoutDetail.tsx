import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  CharacterAvatar,
  Checkbox,
  entityLinkClassName,
  Modal,
  ProgressBar,
} from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { InlineError } from '@/components/ui/InlineError';
import { autoTickKey, sentShareLinks } from '@/engine/communities/fleetShareWallet';
import { localLinkWindow, markPaid, walletShares } from '@/engine/fleets/payout';
import type { FleetOp, FleetOpPayout } from '@/engine/fleets/types';
import {
  rememberTouchedShares,
  useAutoTickShares,
  useOwnWalletJournal,
} from '@/features/communities/fleetShareWalletLinks';
import {
  PayoutOpenInEvePrompt,
  PayoutShareActions,
} from '@/features/communities/PayoutShareActions';
import { ShareLinkLine } from '@/features/communities/ShareWalletLine';
import { formatIsk } from '@/lib/isk';
import { useTimeZone } from '@/lib/timeFormat';
import { changeOp } from './fleetStore';
import { formatOpStart } from './opText';

export function LocalPayoutDetail({
  op,
  ops,
  payout,
  onClose,
}: {
  op: FleetOp;
  ops: readonly FleetOp[];
  payout: FleetOpPayout;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const [removing, setRemoving] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [failed, setFailed] = useState(false);
  const change = (next: (current: FleetOpPayout[]) => FleetOpPayout[]) =>
    changeOp(op.id, (current) => ({ payouts: next(current.payouts ?? []) }));
  const setPaid = (characterIds: number[] | null, paid: boolean) =>
    change((payouts) => markPaid(payouts, payout.id, characterIds, paid));

  const journal = useOwnWalletJournal(op.characterId, true);
  const shares = useMemo(() => walletShares(payout), [payout]);
  const { from, until } = localLinkWindow(ops, op, payout);
  const links = useMemo(
    () => sentShareLinks({ from, until }, op.characterId, shares, journal ?? []),
    [from, until, op.characterId, shares, journal]
  );
  useAutoTickShares({
    owner: `${op.id}:${payout.id}`,
    payoutId: payout.id,
    shares,
    links,
    setPaid: (shareId) => setPaid([Number(shareId)], true),
    onTicked: () => undefined,
    onFailed: () => setFailed(true),
  });

  const toggle = async (characterId: number, paid: boolean) => {
    setFailed(false);
    try {
      await setPaid([characterId], paid);
      await rememberTouchedShares([autoTickKey(payout.id, String(characterId))]);
    } catch {
      setFailed(true);
    }
  };

  const paidCount = payout.shares.filter((share) => share.paid).length;
  const paidLabel = t('communities.payouts.paidOf', {
    paid: paidCount,
    total: payout.shares.length,
  });

  return (
    <Modal open onClose={onClose} title={payout.name} placement="wide">
      <div className="space-y-3 p-4 text-sm">
        <p className="text-xs text-text-dim">
          {t('fleets.payouts.fromOp')}{' '}
          <Link to={`/fleets/${op.id}`} className={entityLinkClassName('font-semibold')}>
            {op.name}
          </Link>
          {' · '}
          {formatOpStart(op.startedAt ?? op.startsAt, timeZone, t)}
        </p>
        <div className="space-y-1">
          <p className="text-xs text-text-dim">{paidLabel}</p>
          <ProgressBar
            label={paidLabel}
            value={paidCount}
            max={Math.max(1, payout.shares.length)}
          />
        </div>
        {failed && <InlineError>{t('communities.payouts.detail.setFailed')}</InlineError>}
        {paidCount < payout.shares.length && (
          <Button size="sm" onClick={() => setMarkingAll(true)}>
            {t('communities.payouts.detail.markAll')}
          </Button>
        )}
        <PayoutOpenInEvePrompt />
        <ul
          aria-label={t('fleets.payouts.split.shares')}
          className="divide-y divide-line rounded-xs border border-line"
        >
          {payout.shares.map((share) => (
            <li key={share.characterId} className="flex flex-wrap items-center gap-x-3 px-3 py-1.5">
              <label className={touchCheckboxLabelClassName}>
                <Checkbox
                  aria-label={t('communities.payouts.detail.paidToggle', {
                    name: share.pilotName,
                  })}
                  checked={share.paid}
                  onChange={(event) => void toggle(share.characterId, event.target.checked)}
                />
              </label>
              <CharacterAvatar characterId={share.characterId} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{share.pilotName}</span>
                <span className="block text-xs text-text-dim">
                  <ShareLinkLine link={links.get(String(share.characterId))} />
                </span>
              </span>
              <span className="shrink-0 tabular-nums">
                {t('communities.payouts.isk', { isk: formatIsk(share.isk) })}
              </span>
              <span className="flex w-full justify-end sm:w-auto">
                <PayoutShareActions
                  characterId={share.characterId}
                  pilotName={share.pilotName}
                  isk={share.isk}
                />
              </span>
            </li>
          ))}
        </ul>
        <Button size="sm" onClick={() => setRemoving(true)}>
          {t('fleets.payouts.remove')}
        </Button>
      </div>
      <ConfirmDialog
        open={markingAll}
        title={t('communities.payouts.detail.markAllTitle')}
        body={t('communities.payouts.detail.markAllBody')}
        actionLabel={t('communities.payouts.detail.markAll')}
        danger={false}
        onClose={() => setMarkingAll(false)}
        onConfirm={async () => {
          await setPaid(null, true);
          await rememberTouchedShares(
            payout.shares.map((share) => autoTickKey(payout.id, String(share.characterId)))
          );
        }}
      />
      <ConfirmDialog
        open={removing}
        title={t('fleets.payouts.removeTitle', { name: payout.name })}
        body={t('fleets.payouts.removeBody')}
        actionLabel={t('fleets.payouts.remove')}
        onClose={() => setRemoving(false)}
        onConfirm={async () => {
          await change((payouts) => payouts.filter((entry) => entry.id !== payout.id));
          onClose();
        }}
      />
    </Modal>
  );
}
