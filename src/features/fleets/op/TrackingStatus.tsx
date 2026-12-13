import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantBanner } from '@/app/GrantNote';
import { Button } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { opState, type FleetViewer } from '@/engine/fleets/ops';
import { trackingView } from '@/engine/fleets/opView';
import type { FleetOp } from '@/engine/fleets/types';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { changeOp, reopenOp, startTracking } from '../fleetStore';
import { readLiveFleets } from '../readLiveFleets';
import { TrackFleetDialog } from '../TrackFleetDialog';
import { TRACKING_TONE } from '../trackingTone';
import { useFleetClock } from './useFleetClock';

async function resume(opId: string) {
  await startTracking(opId, Date.now());
  await readLiveFleets();
}

export function TrackingStatus({ op, viewer }: { op: FleetOp; viewer: FleetViewer }) {
  const { t } = useTranslation();
  const now = useTicker(MINUTE_MS / 4);
  const clock = useFleetClock();
  const [starting, setStarting] = useState(false);
  const state = opState(op);
  if (state === 'cancelled') return null;
  if (state !== 'live' && !viewer.creator && !viewer.boss) return null;
  if (state === 'done') {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs text-text-dim">
        <span>{t('fleets.op.tracking.detail.done')}</span>
        <Button size="sm" onClick={() => void reopenOp(op.id)}>
          {t('fleets.op.tracking.reopen')}
        </Button>
      </div>
    );
  }

  const view = state === 'planned' ? 'off' : trackingView(op, now, viewer.boss);
  const lastRead = op.attendance.lastReadAt;
  const detailKey =
    state === 'planned'
      ? viewer.boss
        ? 'off'
        : 'waitingBoss'
      : view === 'paused' && lastRead === null
        ? 'noReads'
        : view === 'off'
          ? 'offLive'
          : view;
  const detail = t(`fleets.op.tracking.detail.${detailKey}`, {
    boss: op.bossName,
    time: lastRead === null ? '' : clock.when(lastRead),
  });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-text-dim">
        <p className="flex flex-wrap items-center gap-2" role="status">
          <Pill tone={TRACKING_TONE[view]}>{t(`fleets.op.tracking.label.${view}`)}</Pill>
          <span>{detail}</span>
        </p>
        {view !== 'running' && viewer.boss && (
          <Button
            size="sm"
            variant="primary"
            onClick={() => (state === 'planned' ? setStarting(true) : void resume(op.id))}
          >
            {t(state === 'planned' ? 'fleets.op.tracking.start' : 'fleets.op.tracking.resume')}
          </Button>
        )}
        {state === 'live' && viewer.boss && op.trackStatus !== 'off' && (
          <Button size="sm" onClick={() => void changeOp(op.id, () => ({ trackStatus: 'off' }))}>
            {t('fleets.op.tracking.stop')}
          </Button>
        )}
      </div>
      {viewer.boss && (
        <GrantBanner characterId={op.bossId} endpoints={['getCharacterFleet', 'getFleetMembers']} />
      )}
      <TrackFleetDialog open={starting} onClose={() => setStarting(false)} op={op} />
    </div>
  );
}
