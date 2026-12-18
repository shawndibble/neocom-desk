import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import '@/i18n';
import { InlineCommandSearch } from './InlineCommandSearch';

vi.mock('./paletteChunk', () => ({
  loadCommandPalette: () => Promise.reject(new Error('chunk failed')),
}));

function Harness() {
  const [query, setQuery] = useState('');
  return <InlineCommandSearch query={query} onQueryChange={setQuery} placeholder="Search" />;
}

describe('InlineCommandSearch', () => {
  it('keeps the box and what was typed, and says search did not load, when its chunk fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('searchbox'));
    await user.keyboard('jita');
    expect(await screen.findByRole('alert')).toHaveTextContent(/search didn't load/i);
    expect(screen.getByRole('searchbox')).toHaveValue('jita');
  });
});
