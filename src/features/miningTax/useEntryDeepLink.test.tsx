import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { DisplayRow } from './groupRows';
import { useEntryDeepLink } from './useEntryDeepLink';

const bookRow = { key: 'book-1', row: {}, assignment: { id: 'book-1' } } as unknown as DisplayRow;

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={['/mining/tax?tax.entry=book-1']}>{children}</MemoryRouter>
);

describe('useEntryDeepLink', () => {
  it('opens a book row that arrives after the ledger finished loading', () => {
    const openDetail = vi.fn();
    const { rerender } = renderHook(
      ({ rows, waiting }: { rows: readonly DisplayRow[]; waiting: boolean }) =>
        useEntryDeepLink(true, rows, waiting, openDetail),
      { wrapper, initialProps: { rows: [] as readonly DisplayRow[], waiting: true } }
    );
    rerender({ rows: [bookRow], waiting: false });
    expect(openDetail).toHaveBeenCalledWith(bookRow);
  });

  it('gives up once nothing is still loading', () => {
    const openDetail = vi.fn();
    const { rerender } = renderHook(
      ({ rows, waiting }: { rows: readonly DisplayRow[]; waiting: boolean }) =>
        useEntryDeepLink(true, rows, waiting, openDetail),
      { wrapper, initialProps: { rows: [] as readonly DisplayRow[], waiting: false } }
    );
    rerender({ rows: [bookRow], waiting: false });
    expect(openDetail).not.toHaveBeenCalled();
  });
});
