import { useEffect, useRef, type PointerEvent } from 'react';
import { CONTEXT_MENU_HOLD_MS } from '@/components/ui/liftAfterHold';

interface Pending {
  timer: ReturnType<typeof setTimeout>;
  x: number;
  y: number;
}

export function useTouchHold(
  slopPx: number,
  onHold: (clientX: number, clientY: number) => boolean
) {
  const pending = useRef<Pending | null>(null);
  const held = useRef(false);
  const onHoldRef = useRef(onHold);
  useEffect(() => {
    onHoldRef.current = onHold;
  });
  const clear = () => {
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = null;
  };
  useEffect(() => clear, []);

  return {
    isHeld: () => held.current,
    handlers: {
      onPointerDownCapture(event: PointerEvent) {
        clear();
        if (event.isPrimary) held.current = false;
        if (event.pointerType === 'mouse' || !event.isPrimary) return;
        const { clientX, clientY } = event;
        pending.current = {
          x: clientX,
          y: clientY,
          timer: setTimeout(() => {
            pending.current = null;
            held.current = onHoldRef.current(clientX, clientY);
          }, CONTEXT_MENU_HOLD_MS),
        };
      },
      onPointerDown(event: PointerEvent) {
        if (event.pointerType !== 'mouse') {
          (event as { defaultPrevented: boolean }).defaultPrevented = true;
        }
      },
      onPointerMove(event: PointerEvent) {
        const p = pending.current;
        if (p && Math.hypot(event.clientX - p.x, event.clientY - p.y) > slopPx) clear();
      },
      onPointerUp: clear,
      onPointerCancel: clear,
    },
    menuOpened() {
      if (!pending.current) return;
      clear();
      held.current = true;
    },
  };
}
