import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDrawerResize } from './useDrawerResize';

const VIEWPORT = window.innerHeight;

function setViewport(height: number) {
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  window.dispatchEvent(new Event('resize'));
}

function keyEvent(key: string) {
  return { key, preventDefault: () => {} } as Parameters<
    ReturnType<typeof useDrawerResize>['onKeyDown']
  >[0];
}

const base = { min: 100, initial: 300, step: 20, maxFraction: 0.5, enabled: true };

afterEach(() => setViewport(VIEWPORT));

describe('useDrawerResize', () => {
  it('caps at the window fraction, then grows back to the asked height', () => {
    setViewport(1000);
    const { result } = renderHook(() => useDrawerResize({ ...base, onDismiss: () => {} }));
    act(() => result.current.onKeyDown(keyEvent('End')));
    expect(result.current.height).toBe(500);

    act(() => setViewport(600));
    expect(result.current.height).toBe(300);
    act(() => setViewport(1000));
    expect(result.current.height).toBe(500);
  });

  it('caps at maxPx when that is lower than the window fraction', () => {
    setViewport(1000);
    const { result } = renderHook(() =>
      useDrawerResize({ ...base, maxPx: 250, onDismiss: () => {} })
    );
    expect(result.current.height).toBe(250);
    expect(result.current.max).toBe(250);
  });

  it('reopens at its initial height after a swipe-away', () => {
    setViewport(1000);
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    const { result } = renderHook(() => useDrawerResize({ ...base, onDismiss }));
    const target = { setPointerCapture: () => {} };
    act(() =>
      result.current.dragProps.onPointerDown({
        pointerType: 'touch',
        button: 0,
        clientY: 500,
        pointerId: 1,
      } as never)
    );
    act(() =>
      result.current.dragProps.onPointerMove({ clientY: 900, currentTarget: target } as never)
    );
    act(() => result.current.dragProps.onPointerUp({} as never));
    act(() => vi.runAllTimers());
    vi.useRealTimers();
    expect(onDismiss).toHaveBeenCalled();
    expect(result.current.height).toBe(300);
  });
});
