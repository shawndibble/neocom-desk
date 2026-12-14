import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ShipHologram } from './ShipHologram';

const show = vi.fn();
const setStance = vi.fn();
const setExpanded = vi.fn();
const setWarp = vi.fn();
const setHighSlots = vi.fn();
const hasWarp = vi.fn(() => Promise.resolve(false));
vi.mock('./hologramRuntime', () => ({
  loadHologram: () => Promise.resolve({ show, hasWarp }),
}));

afterEach(() => {
  show.mockReset();
  setStance.mockReset();
  setExpanded.mockReset();
  setWarp.mockReset();
  setHighSlots.mockReset();
  hasWarp.mockReset();
  hasWarp.mockResolvedValue(false);
});

function shows() {
  show.mockResolvedValue({ setStance, setExpanded, setWarp, setHighSlots });
}

type ShowCall = [HTMLCanvasElement, number, { signal: AbortSignal } & Record<string, unknown>];

function posterOf(container: HTMLElement) {
  return container.querySelector('img')?.getAttribute('src');
}

describe('ShipHologram', () => {
  it("shows CCP's render where the browser has no WebGL 2", () => {
    const { container } = render(<ShipHologram typeId={587} name="Rifter" />);
    expect(posterOf(container)).toContain('images.evetech.net/types/587/render');
    expect(show).not.toHaveBeenCalled();
  });

  describe('with WebGL 2', () => {
    it('shows the type on a canvas of its own and stops when it unmounts', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { container, unmount } = render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      const [canvas, typeId, options] = show.mock.calls[0] as ShowCall;
      expect(typeId).toBe(587);
      expect(container.contains(canvas)).toBe(true);
      unmount();
      expect(options.signal.aborted).toBe(true);
      expect(canvas.isConnected).toBe(false);
    });

    it('shows the fit’s mode at once, then moves to each mode the fit changes to', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { rerender } = render(<ShipHologram typeId={34828} name="Rifter" stance="defense" />);
      await waitFor(() => expect(setStance).toHaveBeenCalledWith('defense', false));
      expect((show.mock.calls[0] as ShowCall)[2].stance).toBe('defense');
      rerender(<ShipHologram typeId={34828} name="Rifter" stance="propulsion" />);
      expect(setStance).toHaveBeenLastCalledWith('propulsion', true);
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('mounts the fit’s high slot modules by slot and follows each refit without reloading', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const fit = (typeIds: Record<number, number>) =>
        Object.entries(typeIds).map(([slotIndex, typeId]) => ({
          slot: 'high' as const,
          slotIndex: Number(slotIndex),
          typeId,
          state: 'online' as const,
        }));
      const midSlot = {
        slot: 'medium' as const,
        slotIndex: 0,
        typeId: 3841,
        state: 'online' as const,
      };
      const { rerender } = render(
        <ShipHologram typeId={587} name="Rifter" modules={[...fit({ 1: 486 }), midSlot]} />
      );
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2].highSlots).toEqual([null, 486]);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      expect(setHighSlots).not.toHaveBeenCalled();
      rerender(<ShipHologram typeId={587} name="Rifter" modules={fit({ 0: 486, 2: 486 })} />);
      expect(setHighSlots).toHaveBeenLastCalledWith([486, null, 486]);
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('offers the warp pose only for a ship that has one, and moves it there and back', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      hasWarp.mockResolvedValue(true);
      render(<ShipHologram typeId={17480} name="Procurer" />);
      const toggle = await screen.findByRole('button', { name: 'fittings.ring.warpShip' });
      expect((show.mock.calls[0] as ShowCall)[2].warp).toBe(false);
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(toggle);
      expect(setWarp).toHaveBeenLastCalledWith(true, true);
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(toggle);
      expect(setWarp).toHaveBeenLastCalledWith(false, true);
    });

    it('comes back to rest when the fit changes ship', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      hasWarp.mockResolvedValue(true);
      const { rerender } = render(<ShipHologram typeId={17480} name="Procurer" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.warpShip' }));
      rerender(<ShipHologram typeId={17478} name="Retriever" />);
      rerender(<ShipHologram typeId={17480} name="Procurer" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(3));
      expect((show.mock.calls[2] as ShowCall)[2].warp).toBe(false);
      const toggle = await screen.findByRole('button', { name: 'fittings.ring.warpShip' });
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
    });

    it('offers no warp control for a ship without a warp pose', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      render(<ShipHologram typeId={587} name="Rifter" />);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      expect(setHighSlots).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: 'fittings.ring.warpShip' })).toBeNull();
    });

    it('draws no picture while it loads, and the canvas appears without gliding', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { container } = render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() => expect(container.firstElementChild).toHaveClass('opacity-100'));
      expect(container.querySelector('img')).toBeNull();
      expect((show.mock.calls[0] as ShowCall)[2]).toMatchObject({
        glide: false,
        compact: false,
        animate: true,
      });
    });

    it('moves the one canvas into a full-page view and back, telling the ship each time', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { container } = render(<ShipHologram typeId={587} name="Rifter" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      const dialog = screen.getByRole('dialog', { name: 'Rifter' });
      const [canvas] = show.mock.calls[0] as ShowCall;
      expect(dialog.contains(canvas)).toBe(true);
      expect(setExpanded).toHaveBeenLastCalledWith(true);
      fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
      await waitFor(() => expect(container.firstElementChild?.contains(canvas)).toBe(true));
      expect(setExpanded).toHaveBeenLastCalledWith(false);
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('enters native fullscreen where it can, and closes when the pilot leaves it', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      let shown: Element | null = null;
      Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        get: () => shown,
      });
      const request = vi.fn(() => {
        shown = document.body;
        return Promise.resolve();
      });
      HTMLElement.prototype.requestFullscreen = request;
      document.exitFullscreen = vi.fn(() => Promise.resolve());
      try {
        const { container } = render(<ShipHologram typeId={587} name="Rifter" />);
        fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
        await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
        shown = null;
        document.dispatchEvent(new Event('fullscreenchange'));
        const [canvas] = show.mock.calls[0] as ShowCall;
        await waitFor(() => expect(container.firstElementChild?.contains(canvas)).toBe(true));
        expect(setExpanded).toHaveBeenLastCalledWith(false);
      } finally {
        Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
        Reflect.deleteProperty(document, 'exitFullscreen');
        Reflect.deleteProperty(document, 'fullscreenElement');
      }
    });

    it('fills in at once under reduced motion', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: true,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
      shows();
      render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2].animate).toBe(false);
    });

    it('stays gone when it is torn down before the ship rejects', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      let reject: (error: Error) => void = () => {};
      show.mockReturnValue(new Promise<void>((_, r) => (reject = r)));
      const { unmount } = render(<ShipHologram typeId={1} name="Rifter" />);
      await waitFor(() => expect(show).toHaveBeenCalled());
      unmount();
      reject(new Error('aborted'));
      await Promise.resolve();
    });

    it("falls back to CCP's render when the ship cannot be shown", async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      show.mockRejectedValue(new Error('no hologram'));
      const { container } = render(<ShipHologram typeId={1} name="Rifter" />);
      await waitFor(() =>
        expect(posterOf(container)).toContain('images.evetech.net/types/1/render')
      );
    });
  });
});
