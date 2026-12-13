import { cx } from '@/lib/cx';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, CharacterAvatar, Checkbox, entityLinkClassName, Modal } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import type { FleetOp, FleetOpPayout } from '@/engine/fleets/types';
import { formatIsk } from '@/lib/isk';
import { useTimeZone } from '@/lib/timeFormat';
import { changeOp } from './fleetStore';
import { formatOpStart } from './opText';

export function LocalPayoutDetail({
  op,
  payout,
  onClose,
}: {
  op: FleetOp;
  payout: FleetOpPayout;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const [removing, setRemoving] = useState(false);
  const change = (next: (current: FleetOpPayout[]) => FleetOpPayout[]) =>
    changeOp(op.id, (current) => ({ payouts: next(current.payouts ?? []) }));
  const setPaid = (characterId: number, paid: boolean) =>
    change((payouts) =>
      payouts.map((entry) =>
        entry.id === payout.id
          ? {
              ...entry,
              shares: entry.shares.map((share) =>
                share.characterId === characterId ? { ...share, paid } : share
              ),
            }
          : entry
      )
    );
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
        <ul
          aria-label={t('fleets.payouts.split.shares')}
          className="divide-y divide-line rounded-xs border border-line"
        >
          {payout.shares.map((share) => (
            <li key={share.characterId} className="flex items-center gap-3 px-3 py-1.5">
              <CharacterAvatar characterId={share.characterId} />
              <span className="min-w-0 flex-1 truncate">{share.pilotName}</span>
              <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                <label className={cx(touchCheckboxLabelClassName, 'gap-1.5 text-xs')}>
                  <Checkbox
                    checked={share.paid}
                    onChange={(event) => void setPaid(share.characterId, event.target.checked)}
                  />
                  {t('fleets.payouts.paid')}
                </label>
                <span className="tabular-nums">
                  {t('communities.payouts.isk', { isk: formatIsk(share.isk) })}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <Button size="sm" onClick={() => setRemoving(true)}>
          {t('fleets.payouts.remove')}
        </Button>
      </div>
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
