import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton, Modal } from '@/components/ui';
import { Fullscreen } from '@/components/ui/icons';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import type { ShipView } from '@neocomdesk/eve-ship-hologram';
import { loadHologram } from './hologramRuntime';
import type { TacticalModeKind } from '@/engine/fittings/tacticalModes';
import { ShipRender } from './Readout';

type Status = 'loading' | 'shown' | 'failed';

function useNativeFullscreen(host: HTMLElement | null, close: () => void) {
  useEffect(() => {
    const layer = host?.closest('dialog')?.firstElementChild;
    if (!(layer instanceof HTMLElement) || typeof layer.requestFullscreen !== 'function') return;
    const left = () => {
      if (!document.fullscreenElement) close();
    };
    void layer.requestFullscreen().then(
      () => document.addEventListener('fullscreenchange', left),
      () => undefined
    );
    return () => {
      document.removeEventListener('fullscreenchange', left);
      if (document.fullscreenElement === layer) void document.exitFullscreen().catch(() => {});
    };
  }, [host, close]);
}

export function ShipHologram({
  typeId,
  name,
  compact = false,
  stance,
}: {
  typeId: number;
  name?: string;
  compact?: boolean;
  stance?: TacticalModeKind;
}) {
  const { t } = useTranslation();
  const holder = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [fullHost, setFullHost] = useState<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const collapse = useCallback(() => setExpanded(false), []);
  const shownShip = useRef<ShipView | null>(null);
  const expandedNow = useRef(false);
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
  const open = expanded && !unavailable;

  useEffect(() => {
    stanceNow.current = stance;
    if (stance) shownShip.current?.setStance(stance, animate.current);
  }, [stance]);

  useEffect(() => {
    const host = holder.current;
    if (!host || unavailable) return;
    const drawn = document.createElement('canvas');
    drawn.className = 'block h-full w-full cursor-grab active:cursor-grabbing';
    host.append(drawn);
    setCanvas(drawn);
    const controller = new AbortController();
    const { signal } = controller;
    loadHologram()
      .then((hologram) =>
        hologram.show(drawn, typeId, {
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
        if (expandedNow.current) shown.setExpanded(true);
      })
      .catch(() => {
        if (!signal.aborted) setStatus((now) => (now === 'shown' ? now : 'failed'));
      });
    return () => {
      controller.abort();
      shownShip.current = null;
      drawn.remove();
      setCanvas(null);
    };
  }, [typeId, unavailable, compact]);

  useEffect(() => {
    expandedNow.current = open;
    shownShip.current?.setExpanded(open);
    const home = holder.current;
    if (!canvas || !home) return;
    if (open && fullHost) fullHost.append(canvas);
    else home.append(canvas);
  }, [canvas, open, fullHost]);

  useNativeFullscreen(open ? fullHost : null, collapse);

  if (unavailable) return <ShipRender typeId={typeId} />;
  return (
    <>
      <div
        ref={holder}
        aria-hidden="true"
        className={`absolute inset-0 transition-opacity duration-150 motion-reduce:transition-none ${status === 'shown' ? 'opacity-100' : 'opacity-0'}`}
      />
      {status === 'shown' && (
        <IconButton
          icon={<Fullscreen />}
          label={t('fittings.ring.expandShip')}
          size="sm"
          aria-haspopup="dialog"
          className="absolute bottom-[6%] left-1/2 -translate-x-1/2 bg-bg/70"
          onClick={() => setExpanded(true)}
        />
      )}
      <Modal open={open} onClose={collapse} title={name ?? ''} placement="full">
        <div ref={setFullHost} aria-hidden="true" className="absolute inset-0 bg-bg" />
      </Modal>
    </>
  );
}
