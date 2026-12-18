import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { LandingBackdrop } from './LandingBackdrop';

describe('LandingBackdrop', () => {
  it('draws a decorative space layer and a hidden, eagerly loaded ship render', () => {
    const { container } = render(<LandingBackdrop />);
    expect(container.querySelector('.lp-layer-space')).toHaveAttribute('aria-hidden', 'true');
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('aria-hidden', 'true');
    expect(img).toHaveAttribute('loading', 'eager');
    expect(img).toHaveAttribute('src', '/landing/megathron.webp');
  });
});
