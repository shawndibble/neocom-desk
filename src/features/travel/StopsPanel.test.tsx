import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { PHONE_QUERY } from '@/lib/useIsPhone';
import { stubViewport } from '@/test/viewport';
import { StopsPanel } from './StopsPanel';

const stops = [
  { systemId: 1, stationId: null },
  { systemId: 2, stationId: null },
  { systemId: 3, stationId: null },
];

function renderPanel(
  ship: { field?: ReactNode; name?: string | null } = {},
  list: typeof stops = stops,
  optimizeBlocked: string | null = null
) {
  const onStopsChange = vi.fn();
  render(
    <MemoryRouter>
      <StopsPanel
        fromId={9}
        fromName="Start"
        fromTrigger="Start"
        onFromChange={vi.fn()}
        stops={list}
        onStopsChange={onStopsChange}
        settings={{ optimize: false, returnToStart: false, keepLastStopLast: false }}
        onSettingsChange={vi.fn()}
        optimizeBlocked={optimizeBlocked}
        orderNote={null}
        nameOf={(id) => `Sys ${id}`}
        shipField={ship.field}
        shipName={ship.name}
      />
    </MemoryRouter>
  );
  return onStopsChange;
}

describe('StopsPanel reorder without dragging', () => {
  it('Move up / Move down in the row menu reorder the stops, absent at the ends', async () => {
    const user = userEvent.setup();
    const onStopsChange = renderPanel();
    await user.click(screen.getByRole('button', { name: 'More actions for Sys 2' }));
    await user.click(screen.getByRole('menuitem', { name: 'Move up' }));
    expect(onStopsChange).toHaveBeenLastCalledWith([stops[1], stops[0], stops[2]]);
    await user.click(screen.getByRole('button', { name: 'More actions for Sys 2' }));
    await user.click(screen.getByRole('menuitem', { name: 'Move down' }));
    expect(onStopsChange).toHaveBeenLastCalledWith([stops[0], stops[2], stops[1]]);
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'More actions for Sys 1' }));
    expect(screen.queryByRole('menuitem', { name: 'Move up' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Move down' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Remove' }));
    expect(onStopsChange).toHaveBeenLastCalledWith([stops[1], stops[2]]);
  });
});

describe('StopsPanel repeated stops', () => {
  const trips = [
    { systemId: 1, stationId: null },
    { systemId: 2, stationId: null },
    { systemId: 1, stationId: null },
  ];

  it('lists a system visited twice as two rows, and removes only the one asked', async () => {
    const user = userEvent.setup();
    const onStopsChange = renderPanel({}, trips);
    expect(screen.getAllByRole('listitem', { name: /Sys 1/ })).toHaveLength(2);
    const [, second] = screen.getAllByRole('button', { name: 'More actions for Sys 1' });
    await user.click(second);
    await user.click(screen.getByRole('menuitem', { name: 'Remove' }));
    expect(onStopsChange).toHaveBeenLastCalledWith([trips[0], trips[1]]);
  });

  it('names each row by its own station', () => {
    render(
      <MemoryRouter>
        <StopsPanel
          fromId={9}
          fromName="Start"
          fromTrigger="Start"
          onFromChange={vi.fn()}
          stops={[
            { systemId: 1, stationId: 11 },
            { systemId: 2, stationId: null },
            { systemId: 1, stationId: 12 },
          ]}
          onStopsChange={vi.fn()}
          settings={{ optimize: false, returnToStart: false, keepLastStopLast: false }}
          onSettingsChange={vi.fn()}
          optimizeBlocked={null}
          orderNote={null}
          nameOf={(id, station) => `Sys ${id}${station == null ? '' : ` @${station}`}`}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('listitem', { name: /Sys 1 @11/ })).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: /Sys 1 @12/ })).toBeInTheDocument();
  });

  it('says why the order cannot be optimized and turns the switch off', () => {
    renderPanel({}, trips, 'A stop repeats.');
    expect(screen.getByText('A stop repeats.')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Optimize stop order' })).toBeDisabled();
  });
});

describe('StopsPanel route ship', () => {
  it('shows the route ship field beside the stop order options', () => {
    renderPanel({ field: <p>Ship field</p>, name: 'Rhea' });
    expect(screen.getByText('Ship field')).toBeInTheDocument();
  });

  it('offers the route ship before any stop is added, on a phone too', () => {
    const restore = stubViewport(PHONE_QUERY);
    try {
      renderPanel({ field: <p>Ship field</p>, name: 'Rhea' }, []);
      expect(screen.getByText('Ship field')).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it('names the route ship in the collapsed phone summary', () => {
    const restore = stubViewport(PHONE_QUERY);
    try {
      renderPanel({ field: <p>Ship field</p>, name: 'Rhea' });
      expect(screen.getByText('Start → 3 stops · Rhea')).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it('leaves the ship out of the summary when none is picked', () => {
    const restore = stubViewport(PHONE_QUERY);
    try {
      renderPanel({ field: <p>Ship field</p>, name: null });
      expect(screen.getByText('Start → 3 stops')).toBeInTheDocument();
    } finally {
      restore();
    }
  });
});
