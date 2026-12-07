import { useEffect, useRef, useState } from 'react';
import { loadHologramRuntime } from './hologramRuntime';

export function ShipHologram({ typeId }: { typeId: number }) {
  const holder = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const [failed, setFailed] = useState(typeof WebGL2RenderingContext === 'undefined');

  useEffect(() => {
    const host = holder.current;
    if (!host || failed) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'block h-full w-full cursor-grab active:cursor-grabbing';
    host.append(canvas);
    const controller = new AbortController();
    const { signal } = controller;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    loadHologramRuntime()
      .then(({ hologram, showShip }) =>
        showShip(canvas, hologram, typeId, { signal, glide: !still })
      )
      .then(
        () => {
          if (!signal.aborted) setShown(true);
        },
        () => {
          if (!signal.aborted) setFailed(true);
        }
      );
    return () => {
      controller.abort();
      canvas.remove();
    };
  }, [typeId, failed]);

  if (failed) return null;
  return (
    <div
      ref={holder}
      aria-hidden="true"
      className={`absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none ${shown ? 'opacity-100' : 'opacity-0'}`}
    />
  );
}
