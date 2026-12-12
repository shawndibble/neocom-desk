import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import type { ShipView } from '@neocomdesk/eve-ship-hologram';
import { loadHologram } from './hologramRuntime';
import type { TacticalModeKind } from '@/engine/fittings/tacticalModes';
import { ShipRender } from './Readout';

type Status = 'loading' | 'shown' | 'failed';

export function ShipHologram({
  typeId,
  compact = false,
  stance,
}: {
  typeId: number;
  compact?: boolean;
  stance?: TacticalModeKind;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const shownShip = useRef<ShipView | null>(null);
  const stanceNow = useRef(stance);
  const reducedMotion = usePrefersReducedMotion();
  const animate = useRef(!reducedMotion);
  useEffect(() => {
    animate.current = !reducedMotion;
  }, [reducedMotion]);
  const [status, setStatus] = useState<Status>(
    typeof WebGL2RenderingContext === 'undefined' ? 'failed' : 'loading'
  );
  const unavailable = status === 'failed';

  useEffect(() => {
    stanceNow.current = stance;
    if (stance) shownShip.current?.setStance(stance, animate.current);
  }, [stance]);

  useEffect(() => {
    const host = holder.current;
    if (!host || unavailable) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'block h-full w-full cursor-grab active:cursor-grabbing';
    host.append(canvas);
    const controller = new AbortController();
    const { signal } = controller;
    loadHologram()
      .then((hologram) =>
        hologram.show(canvas, typeId, {
          signal,
          stance: stanceNow.current,
          animate: animate.current,
          glide: false,
          compact,
          onLost: () => setStatus('failed'),
        })
      )
      .then((shown) => {
        if (signal.aborted) return;
        shownShip.current = shown;
        setStatus('shown');
        if (stanceNow.current) shown.setStance(stanceNow.current, false);
      })
      .catch(() => {
        if (!signal.aborted) setStatus((now) => (now === 'shown' ? now : 'failed'));
      });
    return () => {
      controller.abort();
      shownShip.current = null;
      canvas.remove();
    };
  }, [typeId, unavailable, compact]);

  if (unavailable) return <ShipRender typeId={typeId} />;
  return (
    <>
      <div
        ref={holder}
        aria-hidden="true"
        className={`absolute inset-0 transition-opacity duration-150 motion-reduce:transition-none ${status === 'shown' ? 'opacity-100' : 'opacity-0'}`}
      />
    </>
  );
}
