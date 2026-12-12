import { describe, expect, it, vi } from 'vitest';
import type { Camera } from './camera';
import { addControls } from './controls';

function setup() {
  const element = document.createElement('div');
  Object.defineProperty(element, 'clientWidth', { value: 400 });
  element.setPointerCapture = vi.fn();
  const camera = { zoom: vi.fn(), rotate: vi.fn() };
  const onMove = vi.fn();
  const abort = new AbortController();
  addControls(element, camera as unknown as Camera, onMove, abort.signal);
  const wheel = (init: WheelEventInit) => {
    const event = new WheelEvent('wheel', { cancelable: true, ...init });
    element.dispatchEvent(event);
    return event;
  };
  const send = (type: string, id: number, x: number, y: number, pointerType = 'touch') => {
    const event = new MouseEvent(type, { clientX: x, clientY: y, button: 0, cancelable: true });
    element.dispatchEvent(Object.assign(event, { pointerId: id, pointerType }));
  };
  return { camera, onMove, abort, wheel, send };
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

describe('addControls drag', () => {
  it('turns and tilts the hull under a mouse', () => {
    const { camera, send } = setup();
    send('pointerdown', 1, 100, 100, 'mouse');
    send('pointermove', 1, 80, 120, 'mouse');
    expect(camera.rotate).toHaveBeenCalledWith(0.2, 0.2);
  });

  it('only turns the hull under one finger, leaving a vertical swipe to the page', () => {
    const { camera, send } = setup();
    send('pointerdown', 1, 100, 100);
    send('pointermove', 1, 80, 120);
    expect(camera.rotate).toHaveBeenCalledWith(0.2, 0);
  });

  it('tilts the hull when two fingers move up or down together', () => {
    const { camera, send } = setup();
    send('pointerdown', 1, 100, 100);
    send('pointerdown', 2, 200, 100);
    send('pointermove', 1, 100, 140);
    send('pointermove', 2, 200, 140);
    expect(camera.rotate).toHaveBeenNthCalledWith(1, 0, 0.2);
    expect(camera.rotate).toHaveBeenNthCalledWith(2, 0, 0.2);
  });

  it('turns the hull when two fingers move sideways together', () => {
    const { camera, send } = setup();
    send('pointerdown', 1, 100, 100);
    send('pointerdown', 2, 200, 100);
    send('pointermove', 1, 60, 100);
    send('pointermove', 2, 160, 100);
    expect(camera.rotate).toHaveBeenLastCalledWith(0.2, 0);
  });

  it('turns and tilts at once when two fingers move diagonally together', () => {
    const { camera, send } = setup();
    send('pointerdown', 1, 100, 100);
    send('pointerdown', 2, 200, 100);
    send('pointermove', 1, 60, 140);
    send('pointermove', 2, 160, 140);
    expect(camera.rotate).toHaveBeenLastCalledWith(0.2, 0.2);
  });

  it('zooms without turning when two fingers pinch level', () => {
    const { camera, send } = setup();
    send('pointerdown', 1, 100, 100);
    send('pointerdown', 2, 200, 100);
    send('pointermove', 1, 50, 100);
    send('pointermove', 2, 250, 100);
    expect(camera.zoom.mock.calls.reduce((total, [factor]) => total * factor, 1)).toBeCloseTo(0.5);
    const turns = camera.rotate.mock.calls.map(([yaw, pitch]) => [yaw, pitch]);
    expect(turns.reduce((sum, [yaw]) => sum + yaw, 0)).toBeCloseTo(0);
    expect(turns.every(([, pitch]) => pitch === 0)).toBe(true);
  });
});
