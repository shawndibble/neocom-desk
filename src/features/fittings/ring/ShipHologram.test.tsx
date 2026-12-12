import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { ShipHologram } from './ShipHologram';

const showShip = vi.fn();
const loadSkin = vi.fn();
const loadIdlePose = vi.fn(async (): Promise<unknown> => null);
const loadStances = vi.fn(async (): Promise<unknown> => null);
const applySkin = vi.fn();
const setStance = vi.fn();
const hologram = { ship: () => ({}) };
vi.mock('./hologramRuntime', () => ({
  loadHologramRuntime: () =>
    Promise.resolve({ hologram, showShip, loadSkin, loadIdlePose, loadStances }),
}));

afterEach(() => {
  showShip.mockReset();
  loadSkin.mockReset();
  loadIdlePose.mockReset();
  loadIdlePose.mockResolvedValue(null);
  applySkin.mockReset();
  setStance.mockReset();
  loadStances.mockReset();
  loadStances.mockResolvedValue(null);
});

function shows() {
  showShip.mockResolvedValue({ partCount: 2, applySkin, setStance });
  loadSkin.mockResolvedValue(null);
}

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
      shows();
      const { container, unmount } = render(<ShipHologram typeId={587} />);
      await waitFor(() => expect(showShip).toHaveBeenCalledTimes(1));
      const [canvas, , typeId, options] = showShip.mock.calls[0] as [
        HTMLCanvasElement,
        unknown,
        number,
        { signal: AbortSignal; pose: Promise<unknown> },
      ];
      expect(typeId).toBe(587);
      expect(loadIdlePose).toHaveBeenCalledWith(587);
      await expect(options.pose).resolves.toBeNull();
      expect(container.contains(canvas)).toBe(true);
      unmount();
      expect(options.signal.aborted).toBe(true);
      expect(canvas.isConnected).toBe(false);
    });

    it('shows the fit’s mode at once, then moves to each mode the fit changes to', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { rerender } = render(<ShipHologram typeId={34828} stance="defense" />);
      await waitFor(() => expect(setStance).toHaveBeenCalledWith('defense', false));
      const [, , , options] = showShip.mock.calls[0] as [
        unknown,
        unknown,
        number,
        { stance: string },
      ];
      expect(options.stance).toBe('defense');
      expect(loadStances).toHaveBeenCalledWith(34828, expect.any(AbortSignal));
      rerender(<ShipHologram typeId={34828} stance="propulsion" />);
      expect(setStance).toHaveBeenLastCalledWith('propulsion', true);
      expect(showShip).toHaveBeenCalledTimes(1);
    });

    it('shows the hologram without its idle pose when the pose cannot be loaded', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      loadIdlePose.mockRejectedValue(new Error('offline'));
      render(<ShipHologram typeId={587} />);
      await waitFor(() => expect(showShip).toHaveBeenCalledTimes(1));
      const options = showShip.mock.calls[0]?.[3] as { pose: Promise<unknown> };
      await expect(options.pose).resolves.toBeNull();
    });

    it('draws no picture while it loads, and the canvas appears without gliding', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { container } = render(<ShipHologram typeId={587} />);
      await waitFor(() => expect(container.lastElementChild).toHaveClass('opacity-100'));
      expect(container.querySelector('img')).toBeNull();
      expect(showShip.mock.calls[0]?.[3]).toMatchObject({ glide: false });
    });

    it('fills in with the skin the type has, animated, and keeps the hologram when it has none', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      const skin = { sets: [], colors: {} };
      showShip.mockResolvedValue({ partCount: 2, applySkin, setStance });
      loadSkin.mockResolvedValueOnce(skin).mockRejectedValueOnce(new Error('offline'));
      const first = render(<ShipHologram typeId={587} />);
      await waitFor(() => expect(applySkin).toHaveBeenCalledWith(skin, true));
      expect(loadSkin.mock.calls[0]).toEqual([587, 2, expect.any(AbortSignal)]);
      first.unmount();

      applySkin.mockClear();
      const second = render(<ShipHologram typeId={587} />);
      await waitFor(() => expect(loadSkin).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(second.container.lastElementChild).toHaveClass('opacity-100'));
      expect(applySkin).not.toHaveBeenCalled();
    });

    it('fills in at once under reduced motion', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: true,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
      const skin = { sets: [], colors: {} };
      showShip.mockResolvedValue({ partCount: 1, applySkin, setStance });
      loadSkin.mockResolvedValue(skin);
      render(<ShipHologram typeId={587} />);
      await waitFor(() => expect(applySkin).toHaveBeenCalledWith(skin, false));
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
