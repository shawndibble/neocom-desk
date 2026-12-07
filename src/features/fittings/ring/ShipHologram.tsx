import { REST_ZOOM } from './hologram/camera';
import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import { loadHologramRuntime } from './hologramRuntime';
import { ShipRender } from './Readout';

type Status = 'loading' | 'shown' | 'failed';

export function ShipHologram({ typeId, compact = false }: { typeId: number; compact?: boolean }) {
  const holder = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const animate = useRef(!reducedMotion);
  useEffect(() => {
    animate.current = !reducedMotion;
  }, [reducedMotion]);
  const [poster, setPoster] = useState<string | null>(null);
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
      .then(async ({ hologram, showShip, loadSkin }) => {
        if (!signal.aborted) setPoster(hologram.ship(typeId)?.screenshot ?? null);
        const shown = await showShip(canvas, hologram, typeId, {
          signal,
          glide: false,
          compact,
          onLost: () => setStatus('failed'),
        });
        if (!signal.aborted) setStatus('shown');
        const skin = await loadSkin(typeId, shown.partCount, signal).catch(() => null);
        if (skin) shown.applySkin(skin, animate.current);
      })
      .catch(() => {
        if (!signal.aborted) setStatus((now) => (now === 'shown' ? now : 'failed'));
      });
    return () => {
      controller.abort();
      canvas.remove();
    };
  }, [typeId, unavailable, compact]);

  if (unavailable) return <ShipRender typeId={typeId} />;
  return (
    <>
      {poster && (
        <img
          src={poster}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
          style={{ transform: `scale(${REST_ZOOM})` }}
        />
      )}
      <div
        ref={holder}
        aria-hidden="true"
        className={`absolute inset-0 transition-opacity duration-150 motion-reduce:transition-none ${status === 'shown' ? 'opacity-100' : 'opacity-0'}`}
      />
    </>
  );
}
