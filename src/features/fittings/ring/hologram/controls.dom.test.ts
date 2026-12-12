import { describe, expect, it, vi } from 'vitest';
import type { Camera } from './camera';
import { addControls } from './controls';

function setup() {
  const element = document.createElement('div');
  const camera = { zoom: vi.fn(), rotate: vi.fn() };
  const onMove = vi.fn();
  const abort = new AbortController();
  addControls(element, camera as unknown as Camera, onMove, abort.signal);
  const wheel = (init: WheelEventInit) => {
    const event = new WheelEvent('wheel', { cancelable: true, ...init });
    element.dispatchEvent(event);
    return event;
  };
  return { camera, onMove, abort, wheel };
}

describe('addControls wheel', () => {
  it('zooms on a plain wheel and keeps the page from scrolling', () => {
    const { camera, onMove, wheel } = setup();
    const event = wheel({ deltaY: 100 });
    expect(camera.zoom).toHaveBeenCalledWith(Math.exp(100 * 0.0015));
    expect(onMove).toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it('zooms faster on a trackpad pinch, which arrives with ctrl held', () => {
    const { camera, wheel } = setup();
    wheel({ deltaY: 10, ctrlKey: true });
    expect(camera.zoom).toHaveBeenCalledWith(Math.exp(10 * 0.01));
  });

  it('stops listening once the signal aborts', () => {
    const { camera, abort, wheel } = setup();
    abort.abort();
    const event = wheel({ deltaY: 100 });
    expect(camera.zoom).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});

function pointer(type: string, id: number, x: number, y: number, pointerType = 'touch') {
  const event = new MouseEvent(type, { clientX: x, clientY: y, button: 0, cancelable: true });
  Object.assign(event, { pointerId: id, pointerType });
  return event;
}

function drag() {
  const element = document.createElement('div');
  Object.defineProperty(element, 'clientWidth', { value: 400 });
  element.setPointerCapture = vi.fn();
  const camera = { zoom: vi.fn(), rotate: vi.fn() };
  addControls(element, camera as unknown as Camera, vi.fn(), new AbortController().signal);
  const send = (type: string, id: number, x: number, y: number, pointerType?: string) =>
    element.dispatchEvent(pointer(type, id, x, y, pointerType));
  return { camera, send };
}

describe('addControls drag', () => {
  it('turns and tilts the hull under a mouse', () => {
    const { camera, send } = drag();
    send('pointerdown', 1, 100, 100, 'mouse');
    send('pointermove', 1, 80, 120, 'mouse');
    expect(camera.rotate).toHaveBeenCalledWith(0.2, 0.2);
  });

  it('only turns the hull under one finger, leaving a vertical swipe to the page', () => {
    const { camera, send } = drag();
    send('pointerdown', 1, 100, 100);
    send('pointermove', 1, 80, 120);
    expect(camera.rotate).toHaveBeenCalledWith(0.2, 0);
  });

  it('tilts the hull when two fingers move up or down together', () => {
    const { camera, send } = drag();
    send('pointerdown', 1, 100, 100);
    send('pointerdown', 2, 200, 100);
    send('pointermove', 1, 100, 140);
    send('pointermove', 2, 200, 140);
    expect(camera.rotate).toHaveBeenNthCalledWith(1, 0, 0.2);
    expect(camera.rotate).toHaveBeenNthCalledWith(2, 0, 0.2);
  });
});
