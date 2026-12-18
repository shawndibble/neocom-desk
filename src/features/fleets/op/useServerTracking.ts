import { useCallback, useEffect, useState } from 'react';
import type { FleetOp } from '@/engine/fleets/types';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { changeOp } from '../fleetStore';
import {
  beginServerTracking,
  readServerTracking,
  startServerTracking,
  stopServerTracking,
  takePendingServerTracking,
} from '../serverTracking';

export function useServerTracking(op: FleetOp, enabled: boolean) {
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const available = enabled && op.audience.kind !== 'private';
  const load = useKeyedLoad(
    available ? `${op.id}:${revision}` : null,
    useCallback(() => readServerTracking(op.bossId, op.id), [op.bossId, op.id])
  );
  const until = load.status === 'ready' ? load.data : null;

  const run = useCallback(
    async (work: () => Promise<unknown>) => {
      setBusy(true);
      setFailed(false);
      try {
        await work();
        setRevision((n) => n + 1);
      } catch {
        setFailed(true);
      } finally {
        setBusy(false);
      }
    },
    [setRevision]
  );

  const start = useCallback(
    () =>
      run(async () => {
        const result = await beginServerTracking(op.bossId, op.id);
        if (result.outcome === 'started') {
          await changeOp(op.id, () => ({ trackStatus: 'off' }));
        }
      }),
    [op.bossId, op.id, run]
  );

  useEffect(() => {
    if (!available) return;
    void (async () => {
      if (!(await takePendingServerTracking(op.id))) return;
      await run(async () => {
        await startServerTracking(op.bossId, op.id);
        await changeOp(op.id, () => ({ trackStatus: 'off' }));
      });
    })();
  }, [available, op.bossId, op.id, run]);

  const stop = useCallback(() => run(() => stopServerTracking(op.bossId, op.id)), [op, run]);

  return { available, until, busy, failed, start, stop };
}
