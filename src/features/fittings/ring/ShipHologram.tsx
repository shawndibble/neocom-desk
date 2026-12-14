import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton, Modal } from '@/components/ui';
import { Fullscreen, Warp } from '@/components/ui/icons';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import type { ShipView } from '@neocomdesk/eve-ship-hologram';
import { loadHologram } from './hologramRuntime';
import type { TacticalModeKind } from '@/engine/fittings/tacticalModes';
import type { FittingModule } from '@/engine/fittings/types';
import { MAX_SLOTS_PER_CATEGORY } from '@/engine/fittings/fittingShare';
import { ShipRender } from './Readout';

type Status = 'loading' | 'shown' | 'failed';

const highSlotTypes = (modules: readonly FittingModule[]) => {
  const slots: (number | null)[] = [];
  for (const { slot, slotIndex, typeId } of modules)
    if (slot === 'high' && slotIndex < MAX_SLOTS_PER_CATEGORY) slots[slotIndex] = typeId;
  return Array.from(slots, (typeId) => typeId ?? null);
};

export function ShipHologram({
  typeId,
  name,
  compact = false,
  stance,
  modules = [],
}: {
  typeId: number;
  name: string;
  compact?: boolean;
  stance?: TacticalModeKind;
  modules?: readonly FittingModule[];
}) {
  const { t } = useTranslation();
  const holder = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [fullHost, setFullHost] = useState<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const shownShip = useRef<ShipView | null>(null);
  const expandedNow = useRef(false);
  const stanceNow = useRef(stance);
  const highSlotsKey = JSON.stringify(highSlotTypes(modules));
  const highSlotsNow = useRef<(number | null)[]>(JSON.parse(highSlotsKey));
  const [warp, setWarp] = useState(false);
  const [warpable, setWarpable] = useState<number | null>(null);
  const canWarp = warpable === typeId;
  const warpNow = useRef(warp);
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
    const slots: (number | null)[] = JSON.parse(highSlotsKey);
    highSlotsNow.current = slots;
    shownShip.current?.setHighSlots(slots);
  }, [highSlotsKey]);

  useEffect(
    () => () => {
      warpNow.current = false;
      setWarp(false);
    },
    [typeId]
  );

  useEffect(() => {
    warpNow.current = warp;
    shownShip.current?.setWarp(warp, animate.current);
  }, [warp]);

  useEffect(() => {
    const host = holder.current;
    if (!host || unavailable) return;
    const drawn = document.createElement('canvas');
    drawn.className = 'block h-full w-full cursor-grab active:cursor-grabbing';
    host.append(drawn);
    setCanvas(drawn);
    const controller = new AbortController();
    const { signal } = controller;
    const sentHighSlots = highSlotsNow.current;
    loadHologram()
      .then((hologram) =>
        Promise.all([
          hologram.show(drawn, typeId, {
            signal,
            stance: stanceNow.current,
            warp: warpNow.current,
            highSlots: sentHighSlots,
            animate: animate.current,
            glide: false,
            compact,
            onLost: () => setStatus('failed'),
          }),
          hologram.hasWarp(typeId).catch(() => false),
        ])
      )
      .then(([shown, hasWarp]) => {
        if (signal.aborted) return;
        shownShip.current = shown;
        setWarpable(hasWarp ? typeId : null);
        setStatus('shown');
        if (stanceNow.current) shown.setStance(stanceNow.current, false);
        if (warpNow.current) shown.setWarp(true, false);
        if (highSlotsNow.current !== sentHighSlots) shown.setHighSlots(highSlotsNow.current);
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

  const held = useRef<Animation | null>(null);
  const sweep = (reverse: boolean, done?: () => void) => {
    const home = holder.current?.getBoundingClientRect();
    const dialog = fullHost?.closest('dialog');
    if (!home || !dialog || reducedMotion || typeof dialog.animate !== 'function') {
      done?.();
      return;
    }
    const at = `at ${home.left + home.width / 2}px ${home.top + home.height / 2}px`;
    const from = `circle(${Math.min(home.width, home.height) / 2}px ${at})`;
    const to = `circle(${Math.hypot(window.innerWidth, window.innerHeight)}px ${at})`;
    held.current?.cancel();
    const run = dialog.animate(
      { clipPath: reverse ? [to, from] : [from, to] },
      {
        duration: 380,
        easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
        fill: reverse ? 'forwards' : 'none',
      }
    );
    held.current = reverse ? run : null;
    if (done) run.onfinish = done;
  };
  const closing = useRef(false);
  const collapse = () => {
    if (closing.current) return;
    closing.current = true;
    sweep(true, () => {
      closing.current = false;
      setExpanded(false);
    });
  };
  useEffect(() => {
    if (open && fullHost) sweep(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fullHost]);

  if (unavailable) return <ShipRender typeId={typeId} />;
  const warpButton = (size: 'sm' | 'md') => (
    <IconButton
      icon={<Warp />}
      label={t('fittings.ring.warpShip')}
      pressed={warp}
      size={size}
      className="bg-bg/70"
      onClick={() => setWarp(!warp)}
    />
  );
  return (
    <>
      <div
        ref={holder}
        aria-hidden="true"
        className={`absolute inset-0 transition-opacity duration-150 motion-reduce:transition-none ${status === 'shown' ? 'opacity-100' : 'opacity-0'}`}
      />
      {status === 'shown' && (
        <div className="absolute bottom-[6%] left-1/2 flex -translate-x-1/2 gap-1">
          {canWarp && warpButton('sm')}
          <IconButton
            icon={<Fullscreen />}
            label={t('fittings.ring.expandShip')}
            size="sm"
            aria-haspopup="dialog"
            className="bg-bg/70"
            onClick={() => setExpanded(true)}
          />
        </div>
      )}
      <Modal open={open} onClose={collapse} title={name} placement="full">
        <div ref={setFullHost} aria-hidden="true" className="absolute inset-0 bg-bg" />
        {canWarp && (
          <div className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2">
            {warpButton('md')}
          </div>
        )}
      </Modal>
    </>
  );
}
