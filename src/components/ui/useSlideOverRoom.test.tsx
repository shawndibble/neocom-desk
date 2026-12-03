import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useSlideOverRoom } from './useSlideOverRoom';

function Page() {
  const [ref, style] = useSlideOverRoom();
  return (
    <main>
      <div ref={ref} style={style} data-testid="page" />
    </main>
  );
}

function openRightPanel() {
  const panel = document.createElement('div');
  panel.setAttribute('data-slide-over', 'right');
  document.body.appendChild(panel);
  return panel;
}

describe('useSlideOverRoom', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.querySelectorAll('[data-slide-over]').forEach((panel) => panel.remove());
  });

  it('pads the page by the overlap while a right panel is open, and drops it on close', async () => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(2089);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      right: 1916,
    } as DOMRect);
    render(<Page />);
    const page = screen.getByTestId('page');
    expect(page.style.paddingRight).toBe('');

    let panel: HTMLElement | undefined;
    await act(async () => {
      panel = openRightPanel();
    });
    expect(page.style.paddingRight).toBe('243px');

    await act(async () => {
      panel?.remove();
    });
    expect(page.style.paddingRight).toBe('');
  });
});
