import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { BuildPlanAutoBuildControl } from './BuildPlanAutoBuildControl';

const strategySelect = () => screen.getByRole('combobox', { name: 'Build Strategy' });

describe('BuildPlanAutoBuildControl', () => {
  it('opens on Cost-effective', () => {
    render(
      <BuildPlanAutoBuildControl
        strategy="cost-effective"
        maxDepth={2}
        scope={['manufacturing']}
        onApply={vi.fn()}
      />
    );

    expect(strategySelect()).toHaveTextContent('Cost-effective');
  });

  it('has no depth control, no re-run button, and no "Auto Build" header/tooltip (issue #798)', () => {
    render(
      <BuildPlanAutoBuildControl
        strategy="cost-effective"
        maxDepth={2}
        scope={['manufacturing']}
        onApply={vi.fn()}
      />
    );

    expect(screen.queryByRole('combobox', { name: 'Depth' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply Auto Build' })).not.toBeInTheDocument();
    expect(screen.queryByText('Auto Build')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('About Auto Build')).not.toBeInTheDocument();
  });

  it('offers exactly the three Build Strategies', async () => {
    const user = userEvent.setup();
    render(
      <BuildPlanAutoBuildControl
        strategy="cost-effective"
        maxDepth={2}
        scope={['manufacturing']}
        onApply={vi.fn()}
      />
    );

    await user.click(strategySelect());
    const options = await screen.findAllByRole('option');
    expect(options.map((o) => o.textContent?.replace(/^\W+/, ''))).toEqual([
      'Cost-effective',
      'Build',
      'Buy',
    ]);
  });

  it('says reactions are left out, as plain hint text, when Reactions is not eligible — no Manufacturing or Planetary chip', async () => {
    render(
      <BuildPlanAutoBuildControl
        strategy="cost-effective"
        maxDepth={2}
        scope={['manufacturing']}
        onApply={vi.fn()}
      />
    );

    expect(screen.queryByText('Manufacturing')).not.toBeInTheDocument();
    const reactionsChip = screen.getByText('no reactions');
    expect(reactionsChip.tagName).not.toBe('BUTTON');
    fireEvent.pointerMove(reactionsChip);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Edit setup and turn on Include Reactions to use this'
    );
    expect(screen.queryByText('Planetary')).not.toBeInTheDocument();
  });

  it('says reactions are included once in scope (issue #698), with its own tooltip — no Manufacturing or Planetary chip', async () => {
    render(
      <BuildPlanAutoBuildControl
        strategy="cost-effective"
        maxDepth={2}
        scope={['manufacturing', 'reaction']}
        onApply={vi.fn()}
      />
    );

    expect(screen.queryByText('Manufacturing')).not.toBeInTheDocument();
    const reactionsChip = screen.getByText('incl. reactions');
    fireEvent.pointerMove(reactionsChip);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Reaction materials are included when Auto Build runs'
    );
    expect(screen.queryByText('Planetary')).not.toBeInTheDocument();
  });

  it('applies immediately when the Build Strategy changes — no confirmation dialog', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(
      <BuildPlanAutoBuildControl
        strategy="cost-effective"
        maxDepth={2}
        scope={['manufacturing']}
        onApply={onApply}
      />
    );

    await user.click(strategySelect());
    await user.click(screen.getByRole('option', { name: 'Build' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onApply).toHaveBeenCalledWith({ strategy: 'build' });
  });

  it('reselecting the already-shown strategy applies nothing — a controlled select never fires a change event for its own current value', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(
      <BuildPlanAutoBuildControl
        strategy="cost-effective"
        maxDepth={2}
        scope={['manufacturing']}
        onApply={onApply}
      />
    );

    await user.click(strategySelect());
    await user.click(screen.getByRole('option', { name: 'Cost-effective' }));

    expect(onApply).not.toHaveBeenCalled();
  });

  it('shows the strategy the plan was last built with', () => {
    render(
      <BuildPlanAutoBuildControl
        maxDepth={2}
        scope={['manufacturing']}
        strategy="buy"
        onApply={vi.fn()}
      />
    );

    expect(strategySelect()).toHaveTextContent('Buy');
  });

  it('shows the strategy, with no placeholder and no reset link, until the player makes a choice', () => {
    render(
      <BuildPlanAutoBuildControl
        strategy="cost-effective"
        maxDepth={2}
        scope={['manufacturing']}
        onApply={vi.fn()}
      />
    );

    expect(strategySelect()).toHaveTextContent('Cost-effective');
    expect(screen.queryByText('Custom')).not.toBeInTheDocument();
    expect(screen.queryByText(/manual choice/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reset/ })).not.toBeInTheDocument();
  });

  it('shows Custom in place of the strategy once the plan has manual choices, and Custom cannot be picked', async () => {
    const user = userEvent.setup();
    render(
      <BuildPlanAutoBuildControl
        maxDepth={2}
        scope={['manufacturing']}
        strategy="custom"
        onApply={vi.fn()}
      />
    );

    expect(strategySelect()).toHaveTextContent('Custom');
    await user.click(strategySelect());
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Cost-effective',
      'Build',
      'Buy',
    ]);
  });

  it('picking one of the three from Custom applies it, which is how the manual choices are reset', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(
      <BuildPlanAutoBuildControl
        maxDepth={2}
        scope={['manufacturing']}
        strategy="custom"
        onApply={onApply}
      />
    );

    await user.click(strategySelect());
    await user.click(screen.getByRole('option', { name: 'Build' }));

    expect(onApply).toHaveBeenCalledWith({ strategy: 'build' });
  });

  it('disables the Build Strategy select when the plan has nothing to auto-build', () => {
    render(
      <BuildPlanAutoBuildControl
        strategy="cost-effective"
        maxDepth={0}
        scope={['manufacturing']}
        onApply={vi.fn()}
      />
    );

    expect(strategySelect()).toBeDisabled();
  });

  it('disables the Build Strategy select while prices are not yet loaded', () => {
    render(
      <BuildPlanAutoBuildControl
        strategy="cost-effective"
        maxDepth={2}
        scope={['manufacturing']}
        disabled
        onApply={vi.fn()}
      />
    );

    expect(strategySelect()).toBeDisabled();
  });
});
