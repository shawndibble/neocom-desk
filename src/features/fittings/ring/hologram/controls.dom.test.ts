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
