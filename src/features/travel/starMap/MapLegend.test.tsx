import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { MapLegend } from './MapLegend';
import { defineLayer, type LayerData } from './layers/types';

vi.mock('./starMapContext', () => ({ useStarMap: () => ({ overlays: [] }) }));

const layer = defineLayer<string>({
  id: 'owner',
  order: 0,
  labelKey: 'travel.starMap.layer.sov',
  load: () => Promise.resolve({ values: new Map(), fetchedAt: null }),
  dot: () => ({ fill: null, r: 2 }),
  legendKey: (v) => v ?? 'none',
  legend: () => [
    { key: 'a', color: '#111111', label: 'Alpha' },
    { key: 'b', color: '#222222', label: 'Bravo' },
  ],
});
const data: LayerData<unknown> = { values: new Map(), fetchedAt: null, status: 'ready' };

function Harness() {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  return <MapLegend layer={layer} data={data} filter={{ hidden, onHiddenChange: setHidden }} />;
}

describe('MapLegend filter', () => {
  it('toggles an entry, then hides and shows them all', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const alpha = screen.getByRole('button', { name: 'Alpha' });
    const bravo = screen.getByRole('button', { name: 'Bravo' });
    expect(screen.getByRole('button', { name: 'Show all' })).toBeDisabled();

    await user.click(alpha);
    expect(alpha).toHaveAttribute('aria-pressed', 'false');
    expect(bravo).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Hide all' }));
    expect(bravo).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Hide all' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(alpha).toHaveAttribute('aria-pressed', 'true');
    expect(bravo).toHaveAttribute('aria-pressed', 'true');
  });

  it('stays a plain legend without a filter', () => {
    render(<MapLegend layer={layer} data={data} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Alpha')).toBeInTheDocument();
  });
});
