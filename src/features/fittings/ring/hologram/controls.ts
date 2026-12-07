import type { Camera } from './camera';
const ROTATION = 4;
export function addControls(
  element: HTMLElement,
  camera: Camera,
  onMove: () => void,
  signal: AbortSignal,
  wheelZoom = true
) {
  const pointers = new Map<
    number,
    {
      x: number;
      y: number;
    }
  >();
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return a && b && Math.hypot(a.x - b.x, a.y - b.y);
  };
  const touchAction = element.style.touchAction;
  element.style.touchAction = 'pan-y';
  signal.addEventListener('abort', () => (element.style.touchAction = touchAction), { once: true });
  const listen = <Type extends keyof HTMLElementEventMap>(
    type: Type,
    listener: (event: HTMLElementEventMap[Type]) => void
  ) => element.addEventListener(type, listener, { signal, passive: false });
  listen('pointerdown', (event) => {
    if (event.button !== 0) return;
    pointers.set(event.pointerId, event);
    element.setPointerCapture(event.pointerId);
  });
  listen('pointermove', (event) => {
    const before = pointers.get(event.pointerId);
    if (before === undefined) return;
    const spreadBefore = spread();
    pointers.set(event.pointerId, event);
    const spreadNow = spread();
    if (spreadBefore && spreadNow) {
      camera.zoom(spreadBefore / spreadNow);
    } else {
      const scale = ROTATION / element.clientWidth;
      const pitch = event.pointerType === 'touch' ? 0 : event.y - before.y;
      camera.rotate((before.x - event.x) * scale, pitch * scale);
    }
    onMove();
  });
  const release = (event: PointerEvent) => pointers.delete(event.pointerId);
  listen('pointerup', release);
  listen('pointercancel', release);
  listen('touchmove', (event) => {
    if (pointers.size > 1) event.preventDefault();
  });
  listen('wheel', (event) => {
    if (!wheelZoom && !event.ctrlKey) return;
    event.preventDefault();
    camera.zoom(Math.exp(event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)));
    onMove();
  });
}
