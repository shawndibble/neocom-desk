import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { LandingBackdrop } from './LandingBackdrop';

describe('LandingBackdrop', () => {
  it('draws no layer for the plain tone', () => {
    const { container } = render(<LandingBackdrop tone="plain" />);
    expect(container.querySelector('.lp-layer')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });

  it('adds a decorative tone layer and a lazy, hidden ship render', () => {
    const { container } = render(
      <LandingBackdrop tone="space" ship={{ ship: 'hulk', side: 'right' }} />
    );
    expect(container.querySelector('.lp-layer-space')).toHaveAttribute('aria-hidden', 'true');
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('src', '/landing/hulk.webp');
    expect(img).toHaveClass('lp-ship-right');
  });
});
