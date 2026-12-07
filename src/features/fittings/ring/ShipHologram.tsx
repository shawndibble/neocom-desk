import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import { loadHologramRuntime } from './hologramRuntime';

type Status = 'loading' | 'shown' | 'failed';

export function ShipHologram({ typeId }: { typeId: number }) {
  const holder = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [status, setStatus] = useState<Status>(
    typeof WebGL2RenderingContext === 'undefined' ? 'failed' : 'loading'
  );
  const unavailable = status === 'failed';

  useEffect(() => {
    const host = holder.current;
    if (!host || unavailable) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'block h-full w-full cursor-grab active:cursor-grabbing';
    host.append(canvas);
    const controller = new AbortController();
    const { signal } = controller;
    loadHologramRuntime()
      .then(({ hologram, showShip }) =>
        showShip(canvas, hologram, typeId, { signal, glide: !reducedMotion })
      )
      .then(
        () => {
          if (!signal.aborted) setStatus('shown');
        },
        () => {
          if (!signal.aborted) setStatus('failed');
        }
      );
    return () => {
      controller.abort();
      canvas.remove();
    };
  }, [typeId, reducedMotion, unavailable]);

  if (unavailable) return null;
  return (
    <div
      ref={holder}
      aria-hidden="true"
      className={`absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none ${status === 'shown' ? 'opacity-100' : 'opacity-0'}`}
    />
  );
}
