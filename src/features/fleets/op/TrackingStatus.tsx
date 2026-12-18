import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantBanner } from '@/app/GrantNote';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { Button } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { Pill } from '@/components/ui/Pill';
import { opState, type FleetViewer } from '@/engine/fleets/ops';
import { trackingView } from '@/engine/fleets/opView';
import type { FleetOp } from '@/engine/fleets/types';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useNeedsLogin } from '@/stores/authFailure';
import { changeOp, startTracking } from '../fleetStore';
import { readLiveFleets } from '../readLiveFleets';
import { TrackFleetDialog } from '../TrackFleetDialog';
import { TRACKING_TONE } from '../trackingTone';
import { formatDuration } from '@/lib/duration';
import { SERVER_TRACKING_MAX_HOURS } from '../serverTracking';
import { ServerTrackingSwitch } from './ServerTracking';
import { useServerTracking } from './useServerTracking';
import { useFleetClock } from './useFleetClock';

const FLEET_ENDPOINTS = ['getCharacterFleet', 'getFleetMembers'] as const;

async function resume(opId: string) {
  await startTracking(opId, Date.now());
  await readLiveFleets();
}

export function TrackingStatus({ op, viewer }: { op: FleetOp; viewer: FleetViewer }) {
  const { t } = useTranslation();
  const now = useTicker(MINUTE_MS / 4);
  const clock = useFleetClock();
  const [starting, setStarting] = useState(false);
  useHydratedStore(useNeedsLogin);
  const loginRefused = useNeedsLogin((store) => store.value.includes(op.bossId));
  const lacksScope = useCharacterLacksEndpoints(op.bossId, FLEET_ENDPOINTS);
  const server = useServerTracking(op, viewer.boss);
  const needsGrant = lacksScope || loginRefused || op.trackStatus === 'no-access';
  const state = opState(op);
  const notice = t(`fleets.op.notice.${state === 'done' ? 'recorded' : 'tracked'}`);
  if (state === 'done' || (state !== 'live' && !viewer.creator && !viewer.boss)) {
    return <p className="text-xs text-text-dim">{notice}</p>;
  }

  const onServer = server.until !== null && state === 'live';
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
  const detail = onServer
    ? t('fleets.op.tracking.server.detail', {
        left: formatDuration(Math.max(0, (server.until! - now) / 1000)),
        hours: SERVER_TRACKING_MAX_HOURS,
      })
    : t(`fleets.op.tracking.detail.${detailKey}`, {
        boss: op.bossName,
        time: lastRead === null ? '' : clock.when(lastRead),
      });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-text-dim">
        <p className="flex flex-wrap items-center gap-2" role="status">
          <Pill tone={onServer ? 'success' : TRACKING_TONE[view]}>
            {onServer
              ? t('fleets.op.tracking.server.label')
              : t(`fleets.op.tracking.label.${view}`)}
          </Pill>
          <span>
            {detail} {notice}
          </span>
        </p>
        {onServer && viewer.boss && (
          <Button size="sm" disabled={server.busy} onClick={() => void server.stop()}>
            {t('fleets.op.tracking.stop')}
          </Button>
        )}
        {!onServer && view !== 'running' && viewer.boss && (
          <Button
            size="sm"
            variant="primary"
            onClick={() => (state === 'planned' ? setStarting(true) : void resume(op.id))}
          >
            {t(state === 'planned' ? 'fleets.op.tracking.start' : 'fleets.op.tracking.resume')}
          </Button>
        )}
        {!onServer && state === 'live' && viewer.boss && op.trackStatus !== 'off' && (
          <Button size="sm" onClick={() => void changeOp(op.id, () => ({ trackStatus: 'off' }))}>
            {t('fleets.op.tracking.stop')}
          </Button>
        )}
        {!onServer && state === 'live' && viewer.boss && server.available && (
          <ServerTrackingSwitch busy={server.busy} onStart={() => void server.start()} />
        )}
      </div>
      {server.failed && viewer.boss && (
        <InlineError>{t('fleets.op.tracking.server.failed')}</InlineError>
      )}
      {viewer.boss && needsGrant && (
        <GrantBanner variant="ghost" characterId={op.bossId} endpoints={FLEET_ENDPOINTS} />
      )}
      <TrackFleetDialog open={starting} onClose={() => setStarting(false)} op={op} />
    </div>
  );
}
