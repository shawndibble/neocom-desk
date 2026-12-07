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

    it('goes away when the ship cannot be shown', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      showShip.mockRejectedValue(new Error('no hologram'));
      const { container } = render(<ShipHologram typeId={1} />);
      await waitFor(() => expect(container.firstChild).toBeNull());
    });
  });
});
