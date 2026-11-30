import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useElementWidth } from './useElementWidth';

afterEach(() => vi.unstubAllGlobals());

function Probe() {
  const [ref, width] = useElementWidth();
  return (
    <div ref={ref} data-width={width}>
      {width}
    </div>
  );
}

describe('useElementWidth', () => {
  it('reads the element width on mount and again on every resize', () => {
    let resize = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      }
    );
    let width = 240;
    const spy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(() => ({ width }) as DOMRect);
    const { container } = render(<Probe />);
    const el = container.firstElementChild as HTMLElement;
    expect(el.dataset.width).toBe('240');
    width = 320;
    act(() => resize());
    expect(el.dataset.width).toBe('320');
    spy.mockRestore();
  });
});
