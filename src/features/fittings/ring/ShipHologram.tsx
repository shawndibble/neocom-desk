import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import { loadHologramRuntime } from './hologramRuntime';
import type { ShownShip } from './hologram/show';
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
  const shownShip = useRef<ShownShip | null>(null);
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
    loadHologramRuntime()
      .then(async ({ hologram, showShip, loadSkin, loadIdlePose, loadStances }) => {
        const shown = await showShip(canvas, hologram, typeId, {
          signal,
          pose: loadIdlePose(typeId).catch(() => null),
          stances: loadStances(typeId, signal).catch(() => null),
          stance: stanceNow.current,
          glide: false,
          compact,
          onLost: () => setStatus('failed'),
        });
        if (signal.aborted) return;
        shownShip.current = shown;
        setStatus('shown');
        if (stanceNow.current) shown.setStance(stanceNow.current, false);
        const skin = await loadSkin(typeId, shown.partCount, signal).catch(() => null);
        if (skin) shown.applySkin(skin, animate.current);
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
