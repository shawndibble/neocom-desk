import type { Camera } from './camera';
const ROTATION = 4;
export function addControls(
  element: HTMLElement,
  camera: Camera,
  onMove: () => void,
  signal: AbortSignal
) {
  const pointers = new Map<
    number,
    {
      x: number;
      y: number;
    }
  >();
  const pair = () => {
    const [a, b] = [...pointers.values()];
    return (
      a && b && { spread: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    );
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
    const pairBefore = pair();
    pointers.set(event.pointerId, event);
    const pairNow = pair();
    const scale = ROTATION / element.clientWidth;
    if (pairBefore && pairNow) {
      const { spread, x, y } = pairNow;
      if (pairBefore.spread && spread && spread !== pairBefore.spread) {
        camera.zoom(pairBefore.spread / spread);
      }
      if (x !== pairBefore.x || y !== pairBefore.y) {
        camera.rotate((pairBefore.x - x) * scale, (y - pairBefore.y) * scale);
      }
    } else {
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
    event.preventDefault();
    camera.zoom(Math.exp(event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)));
    onMove();
  });
}
