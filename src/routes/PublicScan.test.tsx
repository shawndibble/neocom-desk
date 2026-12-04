import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '@/i18n';
import { PublicDscan, PublicLocal } from './PublicScan';

afterEach(cleanup);

function at(kind: 'dscan' | 'local', state: unknown) {
  render(
    <MemoryRouter initialEntries={[{ pathname: `/share/${kind}`, state }]}>
      <Routes>
        <Route path="/" element={<p>home</p>} />
        <Route
          path={`/share/${kind}`}
          element={kind === 'dscan' ? <PublicDscan /> : <PublicLocal />}
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('PublicScan', () => {
  it('goes home with no paste', () => {
    at('local', null);
    expect(screen.getByText('home')).toBeTruthy();
  });

  it('goes home when the paste is the other kind', () => {
    at('dscan', { pilotListText: 'Aria Voss\nBrann Kestrel' });
    expect(screen.getByText('home')).toBeTruthy();
  });
});
