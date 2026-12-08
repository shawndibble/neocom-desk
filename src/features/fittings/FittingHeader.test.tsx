import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { configureClipboard } from '@/lib/clipboard';
import type { Fitting, FittingStats } from '@/engine/fittings/types';
import { FittingHeader } from './FittingHeader';

vi.mock('./fittingStatsText', () => ({ fittingStatsText: () => 'STATS TEXT' }));
vi.mock('./MasteryChip', () => ({
  MasteryChip: ({
    presentation,
    onAvailable,
  }: {
    presentation?: string;
    onAvailable?: (v: boolean) => void;
  }) => {
    if (presentation === 'dialog') onAvailable?.(true);
    return presentation === 'dialog' ? null : <button type="button">Mastery</button>;
  },
}));

const fitting: Fitting = { name: 'Test', shipTypeId: 1, modules: [], drones: [], cargo: [] };

function renderHeader(props: Partial<ComponentProps<typeof FittingHeader>> = {}) {
  return render(
    <MemoryRouter>
      <FittingHeader
        fitting={fitting}
        subtitle=""
        onOpenLibrary={vi.fn()}
        onCompare={vi.fn()}
        onRename={vi.fn()}
        price={null}
        stats={{} as FittingStats}
        badges={{
          alpha: { blockers: [], skillName: (id) => `#${id}` },
          mastery: { hullTypeId: 1, hullName: 'Test', characterId: 1 },
        }}
        save={<button type="button">Save to My Fittings</button>}
        {...props}
      />
    </MemoryRouter>
  );
}

afterEach(() => configureClipboard(null));

describe('FittingHeader on desktop', () => {
  it('keeps the badges in the header and Compare and Copy stats in a ⋮ menu', async () => {
    const onCompare = vi.fn();
    renderHeader({ onCompare });
    expect(screen.getByRole('button', { name: 'Alpha OK' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mastery' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Compare' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy stats' })).toBeNull();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Fitting actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Compare' }));
    expect(onCompare).toHaveBeenCalledOnce();
  });

  it('keeps Improve out of the ⋮ menu, its button beside Open being the one entry', async () => {
    renderHeader({ onImprove: vi.fn() });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Fitting actions' }));
    await screen.findByRole('menuitem', { name: 'Compare' });
    expect(screen.queryByRole('menuitem', { name: 'Improve Fit' })).toBeNull();
  });

  it('opens the library straight from the Open button, with no menu between', async () => {
    const user = userEvent.setup();
    const onOpenLibrary = vi.fn();
    renderHeader({ onOpenLibrary });
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(onOpenLibrary).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menuitem', { name: 'Open a fitting' })).toBeNull();
  });

  it('puts an Improve button between Open and Export, the same height as they are', async () => {
    const onImprove = vi.fn();
    renderHeader({ onImprove });
    const open = screen.getByRole('button', { name: 'Open' });
    const improve = screen.getByRole('button', { name: 'Improve' });
    const exportButton = screen.getByRole('button', { name: 'Export' });
    expect(open.compareDocumentPosition(improve) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      improve.compareDocumentPosition(exportButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(improve.className).toBe(open.className);
    await userEvent.setup().click(improve);
    expect(onImprove).toHaveBeenCalledOnce();
  });

  it('calls the Improve button Fix Fit while the pilot cannot fly a fitted module', async () => {
    const onImprove = vi.fn();
    renderHeader({ onImprove, unflyable: true });
    expect(screen.queryByRole('button', { name: 'Improve' })).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Fix Fit' }));
    expect(onImprove).toHaveBeenCalledOnce();
  });

  it('copies the headline stats from the ⋮ menu and says so', async () => {
    const written: string[] = [];
    configureClipboard(async (text) => {
      written.push(text);
    });
    const user = userEvent.setup();
    renderHeader();
    await user.click(screen.getByRole('button', { name: 'Fitting actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Copy stats' }));
    expect(written).toEqual(['STATS TEXT']);
    await waitFor(() => expect(screen.getAllByText('Stats copied')).toHaveLength(2));
  });

  it('gives Open and Export the quiet look, leaving Save the one primary', () => {
    renderHeader();
    for (const name of ['Open', 'Export']) {
      expect(screen.getByRole('button', { name }).className).not.toMatch(/bg-accent\b/);
    }
  });
});

describe('FittingHeader below desktop', () => {
  it('opens Improve from the ⋮ menu once the menu has closed and refocused its button', async () => {
    const trigger = () => screen.getByRole('button', { name: 'Fitting actions' });
    const onImprove = vi.fn();
    renderHeader({ compact: true, onImprove });
    const user = userEvent.setup();
    await user.click(trigger());
    await user.click(await screen.findByRole('menuitem', { name: 'Improve Fit' }));
    expect(onImprove).toHaveBeenCalledOnce();
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
  });

  it('leaves the Alpha/Omega verdict out of the ⋮ menu when the tab row carries it', async () => {
    renderHeader({
      compact: true,
      badges: { mastery: { hullTypeId: 1, hullName: 'Test', characterId: 1 } },
    });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Fitting actions' }));
    await screen.findByRole('menuitem', { name: 'Compare' });
    expect(screen.queryByText('Alpha OK')).toBeNull();
  });

  it('folds the badges into the ⋮ menu as text and out of the header row', async () => {
    const user = userEvent.setup();
    renderHeader({ compact: true });
    expect(screen.queryByRole('button', { name: 'Alpha OK' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mastery' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Fitting actions' }));
    expect(await screen.findByText('Alpha OK')).toBeTruthy();
    expect(screen.getByText('An Alpha clone can train every skill this fit needs.')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Mastery skills' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Compare' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Copy stats' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Rename fitting' })).toBeTruthy();
  });
});
