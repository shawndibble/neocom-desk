import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { ShipHologram } from './ShipHologram';

const showShip = vi.fn();
vi.mock('./hologramRuntime', () => ({
  loadHologramRuntime: () => Promise.resolve({ hologram: {}, showShip }),
}));

afterEach(() => {
  showShip.mockReset();
});

describe('ShipHologram', () => {
  it('draws nothing where the browser has no WebGL 2', () => {
    const { container } = render(<ShipHologram typeId={587} />);
    expect(container.firstChild).toBeNull();
    expect(showShip).not.toHaveBeenCalled();
  });

  describe('with WebGL 2', () => {
    it('shows the type on a canvas of its own and stops when it unmounts', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      showShip.mockResolvedValue(undefined);
      const { container, unmount } = render(<ShipHologram typeId={587} />);
      await waitFor(() => expect(showShip).toHaveBeenCalledTimes(1));
      const [canvas, , typeId, options] = showShip.mock.calls[0] as [
        HTMLCanvasElement,
        unknown,
        number,
        { signal: AbortSignal },
      ];
      expect(typeId).toBe(587);
      expect(container.contains(canvas)).toBe(true);
      unmount();
      expect(options.signal.aborted).toBe(true);
      expect(canvas.isConnected).toBe(false);
    });

    it('fades in once shown, and glides unless motion is reduced', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      showShip.mockResolvedValue(undefined);
      const { container, unmount } = render(<ShipHologram typeId={587} />);
      await waitFor(() => expect(container.firstElementChild).toHaveClass('opacity-100'));
      expect(showShip.mock.calls[0]?.[3]).toMatchObject({ glide: true });
      unmount();

      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: true,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
      showShip.mockClear();
      render(<ShipHologram typeId={587} />);
      await waitFor(() => expect(showShip).toHaveBeenCalledTimes(1));
      expect(showShip.mock.calls[0]?.[3]).toMatchObject({ glide: false });
    });

    it('stays gone when it is torn down before the ship rejects', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      let reject: (error: Error) => void = () => {};
      showShip.mockReturnValue(new Promise<void>((_, r) => (reject = r)));
      const { unmount } = render(<ShipHologram typeId={1} />);
      await waitFor(() => expect(showShip).toHaveBeenCalled());
      unmount();
      reject(new Error('aborted'));
      await Promise.resolve();
    });

    it('goes away when the ship cannot be shown', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      showShip.mockRejectedValue(new Error('no hologram'));
      const { container } = render(<ShipHologram typeId={1} />);
      await waitFor(() => expect(container.firstChild).toBeNull());
    });
  });
});
