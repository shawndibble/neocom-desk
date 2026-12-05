import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { PricesFromControl, ShowRefiningToggle, ValueOnControl } from './OverviewSettings';

describe('ValueOnControl', () => {
  it('offers buy, split and sell and reports the pick', async () => {
    const onChange = vi.fn();
    render(<ValueOnControl value="buy" onChange={onChange} />);

    expect(screen.getByRole('group', { name: 'Value on' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Split' }));

    expect(onChange).toHaveBeenCalledWith('split');
  });
});

describe('PricesFromControl', () => {
  it('switches between the day mined and now', async () => {
    const onChange = vi.fn();
    render(<PricesFromControl value="mined" onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Now' }));

    expect(onChange).toHaveBeenCalledWith('now');
  });
});

describe('ShowRefiningToggle (issue #1281)', () => {
  it('reflects the current value and flips it on click', async () => {
    const onChange = vi.fn();
    render(<ShowRefiningToggle value={true} onChange={onChange} />);

    const toggle = screen.getByRole('checkbox', { name: 'Show refining' });
    expect(toggle).toBeChecked();

    await userEvent.click(toggle);

    expect(onChange).toHaveBeenCalledWith(false);
  });
});
