import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantBanner } from '@/app/GrantNote';
import { Button } from '@/components/ui';
import { Pill, type PillTone } from '@/components/ui/Pill';
import { opState, type FleetViewer } from '@/engine/fleets/ops';
import { trackingView, type TrackingView } from '@/engine/fleets/opView';
import type { FleetOp } from '@/engine/fleets/types';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { changeOp, startTracking } from '../fleetStore';
import { readLiveFleets } from '../readLiveFleets';
import { TrackFleetDialog } from '../TrackFleetDialog';
import { useFleetClock } from './useFleetClock';

const TONE: Record<TrackingView, PillTone> = {
  running: 'success',
  paused: 'warning',
  'boss-changed': 'warning',
  'not-boss': 'warning',
  unreachable: 'warning',
  'no-access': 'warning',
  off: 'neutral',
};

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
  if (state === 'done' || state === 'cancelled') return null;
  if (state === 'planned' && !viewer.creator && !viewer.boss) return null;

  const view = state === 'planned' ? 'off' : trackingView(op, now);
  const lastRead = op.attendance.lastReadAt;
  const detail =
    view === 'running' && !viewer.boss
      ? t('fleets.op.tracking.detail.byOther', { boss: op.bossName })
      : view === 'paused' && lastRead === null
        ? t('fleets.op.tracking.detail.noReads')
        : view === 'paused'
          ? t('fleets.op.tracking.detail.paused', { time: clock.when(lastRead!) })
          : t(`fleets.op.tracking.detail.${view}`, { boss: op.bossName });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-text-dim">
        <p className="flex flex-wrap items-center gap-2" role="status">
          <Pill tone={TONE[view]}>{t(`fleets.op.tracking.label.${view}`)}</Pill>
          <span>{detail}</span>
        </p>
        {view === 'running' && viewer.boss && (
          <Button size="sm" onClick={() => void changeOp(op.id, () => ({ trackStatus: 'off' }))}>
            {t('fleets.op.tracking.stop')}
          </Button>
        )}
        {view !== 'running' && viewer.boss && (
          <Button
            size="sm"
            variant="primary"
            onClick={() => (state === 'planned' ? setStarting(true) : void resume(op.id))}
          >
            {t(state === 'planned' ? 'fleets.op.tracking.start' : 'fleets.op.tracking.resume')}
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
