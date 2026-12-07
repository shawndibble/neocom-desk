import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { ShipHologram } from './ShipHologram';

const showShip = vi.fn();
const hologram = { ship: () => ({ screenshot: '/hologram/rifter.webp' }) };
vi.mock('./hologramRuntime', () => ({
  loadHologramRuntime: () => Promise.resolve({ hologram, showShip }),
}));

afterEach(() => {
  showShip.mockReset();
});

function posterOf(container: HTMLElement) {
  return container.querySelector('img')?.getAttribute('src');
}

describe('ShipHologram', () => {
  it("shows CCP's render where the browser has no WebGL 2", () => {
    const { container } = render(<ShipHologram typeId={587} />);
    expect(posterOf(container)).toContain('images.evetech.net/types/587/render');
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

    it("draws the hull's own picture at rest, and the canvas takes its place without gliding", async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      showShip.mockResolvedValue(undefined);
      const { container } = render(<ShipHologram typeId={587} />);
      await waitFor(() => expect(container.lastElementChild).toHaveClass('opacity-100'));
      expect(posterOf(container)).toBe('/hologram/rifter.webp');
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

    it("falls back to CCP's render when the ship cannot be shown", async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      showShip.mockRejectedValue(new Error('no hologram'));
      const { container } = render(<ShipHologram typeId={1} />);
      await waitFor(() =>
        expect(posterOf(container)).toContain('images.evetech.net/types/1/render')
      );
    });
  });
});
