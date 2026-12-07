import { useEffect, useRef, useState } from 'react';
import { loadHologramRuntime } from './hologramRuntime';
import { ShipRender } from './Readout';

type Status = 'loading' | 'shown' | 'failed';

export function ShipHologram({ typeId }: { typeId: number }) {
  const holder = useRef<HTMLDivElement>(null);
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
      .then(({ hologram, showShip }) => {
        if (!signal.aborted) setPoster(hologram.ship(typeId)?.screenshot ?? null);
        return showShip(canvas, hologram, typeId, { signal, glide: false });
      })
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
  }, [typeId, unavailable]);

  if (unavailable) return <ShipRender typeId={typeId} />;
  return (
    <>
      {poster && (
        <img
          src={poster}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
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
