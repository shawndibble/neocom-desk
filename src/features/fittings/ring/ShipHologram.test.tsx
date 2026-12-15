import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { ShipHologram } from './ShipHologram';
import { PHONE_QUERY } from '@/lib/useIsPhone';
import { fakeMediaQueryList, stubViewport } from '@/test/viewport';

const show = vi.fn();
const setStance = vi.fn();
const setExpanded = vi.fn();
const setWarp = vi.fn();
const setHighSlots = vi.fn();
const setSubsystems = vi.fn();
const setSkin = vi.fn();
const setBackground = vi.fn();
const capture = vi.fn();
const downloadBlob = vi.fn();
const hasWarp = vi.fn(() => Promise.resolve(false));
const skinsFor = vi.fn(() => Promise.resolve<SkinChoice[]>([]));
vi.mock('./hologramRuntime', () => ({
  loadHologram: () => Promise.resolve({ show, hasWarp, skinsFor }),
}));
vi.mock('@/lib/download', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/download')>()),
  downloadBlob: (...args: unknown[]) => downloadBlob(...args),
}));
vi.mock('@/sde/loadSde', () => ({
  loadShipTree: () =>
    Promise.resolve({
      ships: [
        { typeID: 587, factionID: 500002 },
        { typeID: 641, factionID: 500004 },
        { typeID: 17480, factionID: 500014 },
      ],
    }),
}));

afterEach(() => {
  show.mockReset();
  setStance.mockReset();
  setExpanded.mockReset();
  setWarp.mockReset();
  setHighSlots.mockReset();
  setSubsystems.mockReset();
  setSkin.mockReset();
  setSkin.mockResolvedValue(undefined);
  setBackground.mockReset();
  setBackground.mockResolvedValue(undefined);
  capture.mockReset();
  downloadBlob.mockReset();
  hasWarp.mockReset();
  hasWarp.mockResolvedValue(false);
  skinsFor.mockReset();
  skinsFor.mockResolvedValue([]);
  vi.restoreAllMocks();
  localStorage.clear();
});

function shows() {
  show.mockResolvedValue({
    setStance,
    setExpanded,
    setWarp,
    setHighSlots,
    setSubsystems,
    setSkin,
    setBackground,
    capture,
  });
}

const MEGATHRON_SKINS: SkinChoice[] = [
  { skinId: 1, name: 'Federal Police', materialSetId: 101 },
  { skinId: 2, name: 'Quafe', materialSetId: 102 },
];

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

    it('passes the fit’s subsystems to the view and follows each refit without reloading', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const fit = (ids: number[]) =>
        ids.map((typeId, slotIndex) => ({
          slot: 'subsystem' as const,
          slotIndex,
          typeId,
          state: 'online' as const,
        }));
      const { rerender } = render(
        <ShipHologram typeId={29984} name="Tengu" modules={fit([1, 2, 3, 4])} />
      );
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2].subsystems).toEqual([1, 2, 3, 4]);
      await screen.findByRole('button', { name: 'fittings.ring.expandShip' });
      expect(setSubsystems).not.toHaveBeenCalled();
      rerender(<ShipHologram typeId={29984} name="Tengu" modules={fit([1, 2, 3, 5])} />);
      expect(setSubsystems).toHaveBeenLastCalledWith([1, 2, 3, 5]);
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

    it('offers Appearance, with Background only, for a ship without SKINs', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      render(<ShipHologram typeId={587} name="Rifter" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      expect(screen.getAllByRole('radiogroup')).toHaveLength(1);
      expect(screen.queryByRole('radiogroup', { name: 'fittings.ring.shipSkin' })).toBeNull();
    });

    it('has one Appearance button on the ring, with Background and SKIN, and no SKIN button', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      render(<ShipHologram typeId={641} name="Megathron" />);
      const appearance = await screen.findByRole('button', { name: 'fittings.ring.appearance' });
      expect(screen.queryByRole('button', { name: 'fittings.ring.shipSkin' })).toBeNull();
      fireEvent.click(appearance);
      expect(screen.getAllByRole('radiogroup')).toHaveLength(2);
    });

    it('has the same Appearance button, with Background, on a phone', async () => {
      const restore = stubViewport(PHONE_QUERY);
      try {
        vi.stubGlobal('WebGL2RenderingContext', class {});
        shows();
        skinsFor.mockResolvedValue(MEGATHRON_SKINS);
        render(<ShipHologram typeId={641} name="Megathron" />);
        const appearance = await screen.findByRole('button', {
          name: 'fittings.ring.appearance',
        });
        expect(screen.queryByRole('button', { name: 'fittings.ring.shipSkin' })).toBeNull();
        fireEvent.click(appearance);
        expect(screen.getAllByRole('radiogroup')).toHaveLength(2);
        fireEvent.click(screen.getByRole('radio', { name: 'fittings.ring.backgrounds.caldari' }));
        expect(setBackground).toHaveBeenLastCalledWith('caldari');
      } finally {
        restore();
      }
    });

    it('closes the panel when the window crosses the phone width, so none is left empty', async () => {
      let phone = true;
      const listeners = new Set<(event: MediaQueryListEvent) => void>();
      const spy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) =>
        Object.assign(fakeMediaQueryList(query, query === PHONE_QUERY && phone), {
          addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
            listeners.add(listener),
          removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
            listeners.delete(listener),
        })
      );
      try {
        vi.stubGlobal('WebGL2RenderingContext', class {});
        shows();
        render(<ShipHologram typeId={587} name="Rifter" />);
        fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
        expect(screen.getAllByRole('radiogroup')).toHaveLength(1);
        phone = false;
        act(() =>
          listeners.forEach((listener) => listener({ matches: false } as MediaQueryListEvent))
        );
        expect(screen.queryByRole('radiogroup')).toBeNull();
        expect(screen.getByRole('button', { name: 'fittings.ring.appearance' })).toBeVisible();
      } finally {
        spy.mockRestore();
      }
    });

    it('lists Default then each SKIN, and wears a picked one at once without reloading', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      const choices = within(
        screen.getByRole('radiogroup', { name: 'fittings.ring.shipSkin' })
      ).getAllByRole('radio');
      expect(choices.map((choice) => choice.closest('label')?.textContent)).toEqual([
        'fittings.ring.defaultSkin',
        'Federal Police',
        'Quafe',
      ]);
      expect(choices[0]).toBeChecked();
      fireEvent.click(screen.getByRole('radio', { name: 'Quafe' }));
      expect(setSkin).toHaveBeenLastCalledWith(102);
      expect(screen.getByRole('radio', { name: 'Quafe' })).toBeChecked();
      fireEvent.click(screen.getByRole('radio', { name: 'fittings.ring.defaultSkin' }));
      expect(setSkin).toHaveBeenLastCalledWith(null);
      expect(show).toHaveBeenCalledTimes(1);
    });

    it('wears the SKIN last picked for each hull when it shows that hull again', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      const { rerender } = render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Federal Police' }));
      expect((show.mock.calls[0] as ShowCall)[2].skin).toBeNull();
      rerender(<ShipHologram typeId={24690} name="Hyperion" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(2));
      expect((show.mock.calls[1] as ShowCall)[2].skin).toBeNull();
      expect(screen.queryByRole('radiogroup')).toBeNull();
      rerender(<ShipHologram typeId={641} name="Megathron" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(3));
      expect((show.mock.calls[2] as ShowCall)[2].skin).toBe(101);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      expect(screen.getByRole('radio', { name: 'Federal Police' })).toBeChecked();
    });

    it('keeps the picked SKIN when the view is drawn again, even if this device cannot store it', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('quota');
      });
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      const { rerender } = render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Quafe' }));
      rerender(<ShipHologram typeId={641} name="Megathron" compact />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(2));
      expect((show.mock.calls[1] as ShowCall)[2].skin).toBe(102);
    });

    it('marks Default when the remembered SKIN is no longer offered', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      localStorage.setItem('shipSkin.641', '999');
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      expect(screen.getByRole('radio', { name: 'fittings.ring.defaultSkin' })).toBeChecked();
    });

    it('disables the SKIN list under a Loading… spinner until the picked SKIN is on', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      let worn: () => void = () => undefined;
      setSkin.mockReturnValue(new Promise<void>((resolve) => (worn = resolve)));
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.appearance' }));
      expect(screen.queryByRole('status')).toBeNull();
      fireEvent.click(screen.getByRole('radio', { name: 'Quafe' }));
      expect(screen.getByRole('status', { name: 'common.loadingEllipsis' })).toBeInTheDocument();
      const skinRadios = () =>
        within(screen.getByRole('radiogroup', { name: 'fittings.ring.shipSkin' })).getAllByRole(
          'radio'
        );
      for (const radio of skinRadios()) expect(radio).toBeDisabled();
      worn();
      await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
      for (const radio of skinRadios()) expect(radio).toBeEnabled();
    });

    it('starts on the ship’s race sky, without showing the nebula first, and on the nebula for a ship with none', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { rerender } = render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2].background).toBe('minmatar');
      rerender(<ShipHologram typeId={17480} name="Procurer" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(2));
      expect((show.mock.calls[1] as ShowCall)[2].background).toBe('default');
    });

    it('lists Background above SKIN in the expanded view, and remembers a pick per ship', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      fireEvent.click(
        within(await screen.findByRole('dialog', { name: 'Megathron' })).getByRole('button', {
          name: 'fittings.ring.appearance',
        })
      );
      const groups = screen.getAllByRole('radiogroup');
      expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual([
        'fittings.ring.background',
        'fittings.ring.shipSkin',
      ]);
      const labels = within(groups[0]!)
        .getAllByRole('radio')
        .map((radio) => radio.closest('label')?.textContent);
      expect(labels).toEqual([
        'fittings.ring.backgrounds.default',
        'fittings.ring.backgrounds.transparent',
        'fittings.ring.backgrounds.amarr',
        'fittings.ring.backgrounds.caldari',
        'fittings.ring.backgrounds.gallente',
        'fittings.ring.backgrounds.minmatar',
        'fittings.ring.backgrounds.jove',
      ]);
      expect(
        screen.getByRole('radio', { name: 'fittings.ring.backgrounds.gallente' })
      ).toBeChecked();
      fireEvent.click(screen.getByRole('radio', { name: 'fittings.ring.backgrounds.transparent' }));
      expect(setBackground).toHaveBeenLastCalledWith('transparent');
      expect(localStorage.getItem('shipBackground.641')).toBe('transparent');
      fireEvent.click(screen.getByRole('radio', { name: 'fittings.ring.backgrounds.gallente' }));
      expect(localStorage.getItem('shipBackground.641')).toBe('gallente');
    });

    it('folds Background and SKIN on their own, and keeps them folded for any ship', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      skinsFor.mockResolvedValue(MEGATHRON_SKINS);
      const { rerender } = render(<ShipHologram typeId={641} name="Megathron" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      fireEvent.click(
        within(await screen.findByRole('dialog', { name: 'Megathron' })).getByRole('button', {
          name: 'fittings.ring.appearance',
        })
      );
      const background = screen.getByRole('button', { name: /fittings\.ring\.background/ });
      expect(background).toHaveAttribute('aria-expanded', 'true');
      expect(background).toHaveTextContent('fittings.ring.backgrounds.gallente');
      fireEvent.click(background);
      expect(screen.getAllByRole('radiogroup')).toHaveLength(1);
      expect(screen.getByRole('radiogroup', { name: 'fittings.ring.shipSkin' })).toBeVisible();
      expect(localStorage.getItem('shipAppearance.folded.background')).toBe('1');
      expect(localStorage.getItem('shipAppearance.folded.skin')).toBeNull();
      rerender(<ShipHologram typeId={24690} name="Hyperion" />);
      fireEvent.click(
        within(await screen.findByRole('dialog', { name: 'Hyperion' })).getByRole('button', {
          name: 'fittings.ring.appearance',
        })
      );
      expect(screen.getByRole('button', { name: /fittings\.ring\.background/ })).toHaveAttribute(
        'aria-expanded',
        'false'
      );
    });

    it('wears the remembered background at once when the ship is shown again', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      localStorage.setItem('shipBackground.641', 'jove');
      shows();
      render(<ShipHologram typeId={641} name="Megathron" />);
      await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
      expect((show.mock.calls[0] as ShowCall)[2].background).toBe('jove');
    });

    it('says so when the canvas cannot be saved', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      capture.mockRejectedValue(new Error('blank'));
      render(<ShipHologram typeId={587} name="Rifter" />);
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.savePng' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('fittings.ring.savePngFailed');
      expect(downloadBlob).not.toHaveBeenCalled();
    });

    it('saves the canvas as a PNG named for the ship, from the expanded view', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const blob = new Blob(['png']);
      capture.mockResolvedValue(blob);
      render(<ShipHologram typeId={587} name="Rifter/Navy" />);
      expect(screen.queryByRole('button', { name: 'fittings.ring.savePng' })).toBeNull();
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.expandShip' }));
      fireEvent.click(await screen.findByRole('button', { name: 'fittings.ring.savePng' }));
      await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith('Rifter Navy.png', blob));
    });

    it('draws no picture while it loads, and the canvas appears without gliding', async () => {
      vi.stubGlobal('WebGL2RenderingContext', class {});
      shows();
      const { container } = render(<ShipHologram typeId={587} name="Rifter" />);
      await waitFor(() =>
        expect(container.firstElementChild?.firstElementChild).toHaveClass('opacity-100')
      );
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
