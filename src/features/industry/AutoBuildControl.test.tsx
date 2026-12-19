import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { AutoBuildControl } from './AutoBuildControl';

const strategySelect = () => screen.getByRole('combobox', { name: 'Build Strategy' });
const applyButton = () => screen.getByRole('button', { name: 'Apply' });

describe('AutoBuildControl', () => {
  it('opens on Cost-effective', () => {
    render(<AutoBuildControl maxDepth={2} scope={['manufacturing']} onApply={vi.fn()} />);

    expect(strategySelect()).toHaveTextContent('Cost-effective');
  });

  it('renders trailing tools in the same row as the Build Strategy', () => {
    render(
      <AutoBuildControl
        maxDepth={2}
        scope={['manufacturing']}
        onApply={vi.fn()}
        trailing={<button type="button">Extra tool</button>}
      />
    );

    const row = strategySelect().closest('.flex-wrap');
    expect(row).not.toBeNull();
    expect(row).toContainElement(screen.getByRole('button', { name: 'Extra tool' }));
  });

  it('has no depth control (issue #798)', () => {
    render(<AutoBuildControl maxDepth={2} scope={['manufacturing']} onApply={vi.fn()} />);

    expect(screen.queryByRole('combobox', { name: 'Depth' })).not.toBeInTheDocument();
  });

  it('offers exactly the three Build Strategies', async () => {
    const user = userEvent.setup();
    render(<AutoBuildControl maxDepth={2} scope={['manufacturing']} onApply={vi.fn()} />);

    await user.click(strategySelect());
    const options = await screen.findAllByRole('option');
    expect(options.map((o) => o.textContent?.replace(/^\W+/, ''))).toEqual([
      'Cost-effective',
      'Build',
      'Buy',
    ]);
  });

  it('says reactions are left out when Reactions is not eligible — no Manufacturing or Planetary chip', () => {
    render(<AutoBuildControl maxDepth={2} scope={['manufacturing']} onApply={vi.fn()} />);

    expect(screen.queryByText('Manufacturing')).not.toBeInTheDocument();
    expect(screen.getByText('no reactions')).toBeInTheDocument();
    expect(screen.queryByText('Planetary')).not.toBeInTheDocument();
  });

  it('says reactions are included once in scope (issue #698) — no Manufacturing or Planetary chip', () => {
    render(
      <AutoBuildControl maxDepth={2} scope={['manufacturing', 'reaction']} onApply={vi.fn()} />
    );

    expect(screen.queryByText('Manufacturing')).not.toBeInTheDocument();
    expect(screen.getByText('incl. reactions')).toBeInTheDocument();
    expect(screen.queryByText('Planetary')).not.toBeInTheDocument();
  });

  it('asks for a generic overwrite confirmation before applying — never a computed preview', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<AutoBuildControl maxDepth={2} scope={['manufacturing']} onApply={onApply} />);

    await user.click(applyButton());

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(
        'This will replace every build/buy choice on this plan, including any you made by hand. Continue?'
      )
    ).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('applies the chosen strategy once the confirmation is accepted', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<AutoBuildControl maxDepth={2} scope={['manufacturing']} onApply={onApply} />);

    await user.click(strategySelect());
    await user.click(screen.getByRole('option', { name: 'Build' }));

    await user.click(applyButton());
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }));

    expect(onApply).toHaveBeenCalledWith({ strategy: 'build' });
  });

  it('defaults to Cost-effective when applied without touching the select', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<AutoBuildControl maxDepth={4} scope={['manufacturing']} onApply={onApply} />);

    await user.click(applyButton());
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }));

    expect(onApply).toHaveBeenCalledWith({ strategy: 'cost-effective' });
  });

  it('cancelling the confirmation applies nothing', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<AutoBuildControl maxDepth={2} scope={['manufacturing']} onApply={onApply} />);

    await user.click(applyButton());
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('disables Apply when the plan has nothing to auto-build', () => {
    render(<AutoBuildControl maxDepth={0} scope={['manufacturing']} onApply={vi.fn()} />);

    expect(applyButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it('disables Apply while prices are not yet loaded', () => {
    render(<AutoBuildControl maxDepth={2} scope={['manufacturing']} disabled onApply={vi.fn()} />);

    expect(applyButton()).toHaveAttribute('aria-disabled', 'true');
  });
});
