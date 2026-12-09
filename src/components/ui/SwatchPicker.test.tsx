import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { SwatchPicker } from './SwatchPicker';

describe('SwatchPicker', () => {
  it('offers no color plus eight named swatches in one group', () => {
    render(<SwatchPicker label="Color for Market" value={null} onChange={() => {}} />);
    const group = screen.getByRole('radiogroup', { name: 'Color for Market' });
    expect(group).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(9);
    expect(screen.getByRole('radio', { name: 'No color' })).toBeChecked();
  });

  it('checks the current swatch', () => {
    render(<SwatchPicker label="Color" value="teal" onChange={() => {}} />);
    expect(screen.getByRole('radio', { name: 'Teal' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'No color' })).not.toBeChecked();
  });

  it('reports a pick and a clear', async () => {
    const onChange = vi.fn();
    render(<SwatchPicker label="Color" value="teal" onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Pink' }));
    expect(onChange).toHaveBeenLastCalledWith('pink');
    await userEvent.click(screen.getByRole('radio', { name: 'No color' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
