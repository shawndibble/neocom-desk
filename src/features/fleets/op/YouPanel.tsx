import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import { attendanceRows, fleetLength } from '@/engine/fleets/opView';
import { opState, waitlistOf, type FleetViewer } from '@/engine/fleets/ops';
import type { FleetOp } from '@/engine/fleets/types';
import { SignedUpLine } from './parts';
import { isFull, useShipActions } from './useShipActions';

export function YouPanel({
  op,
  mine,
  viewer,
  shipName,
}: {
  op: FleetOp;
  mine: ReadonlySet<number>;
  viewer: FleetViewer;
  shipName: (typeId: number) => string;
}) {
  const { t } = useTranslation();
  const { primary, withdraw, dialog, signUp, canSignUp } = useShipActions(op, mine);
  const state = opState(op);
  if (state === 'cancelled') return null;
  const rows = attendanceRows(op).filter((row) => mine.has(row.characterId));
  const flew = Math.max(0, ...rows.map((row) => row.ms));
  const queue = waitlistOf(op);
  const position = queue.findIndex((w) => mine.has(w.characterId)) + 1;
  const manages = viewer.creator || viewer.boss;

  return (
    <Panel title={t('fleets.op.you.title')}>
      {state === 'done' ? (
        <p className="text-sm text-text-dim">
          {rows.length > 0
            ? t('fleets.op.you.flew', { length: fleetLength(flew) })
            : t('fleets.op.you.notSeen')}
        </p>
      ) : (
        <div className="space-y-3 text-sm">
          <p>
            {viewer.boss && op.trackStatus !== 'not-boss' && `${t('fleets.op.you.boss')} `}
            {signUp ? (
              <SignedUpLine op={op} signUp={signUp} shipName={shipName} />
            ) : (
              t('fleets.op.you.notSignedUp')
            )}
            {position > 0 &&
              ` ${t('fleets.op.you.waitlistPosition', { position, total: queue.length })}`}
          </p>
          {canSignUp && !signUp && isFull(op) && (
            <p className="text-warning">
              {t(op.hasWaitlist ? 'fleets.op.you.full' : 'fleets.op.you.fullNoWaitlist', {
                limit: op.pilotLimit,
              })}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {manages && primary}
            {withdraw}
          </div>
        </div>
      )}
      {dialog}
    </Panel>
  );
}
