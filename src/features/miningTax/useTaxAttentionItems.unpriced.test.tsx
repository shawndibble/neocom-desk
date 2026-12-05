import { describe, expect, it, vi } from 'vitest';
import { render, renderHook, screen } from '@testing-library/react';
import '@/i18n';
import type { DisplayRow } from './groupRows';
import type { TaxSnapshot } from './taxSnapshot';
import { useTaxAttentionItems } from './useTaxAttentionItems';

const BANIDINE = 45512;
const DATE = '2026-11-20';

const data = {
  entries: [],
  characters: [],
  payeesByCharacter: new Map(),
  paymentLinks: [],
  billedElsewhere: new Map(),
  bookOwned: new Set<string>(),
  unclassified: [],
  reauthCharacters: [],
  fetchedAt: new Date(),
  fromCache: false,
  systemNames: new Map(),
  systemSecurity: new Map(),
  typeNames: new Map([[BANIDINE, 'Banidine']]),
  datedPrices: {
    byHubAndDate: new Map([['jita', new Map([[DATE, new Map([[BANIDINE, 0]])]])]]),
    unpricedByHub: new Map([['jita', new Set([BANIDINE])]]),
    sellFallbackByHubAndDate: new Map(),
    unpriced: new Set([BANIDINE]),
  },
} as unknown as TaxSnapshot;

function displayRow(status: DisplayRow['status']): DisplayRow {
  const oreLines = [{ typeId: BANIDINE, quantity: 100 }];
  return {
    key: 'r1',
    status,
    assignment: null,
    row: {
      characterId: 1,
      characterName: 'Kestrel Vane',
      unassignedOreLines: oreLines,
      entry: { characterId: 1, date: DATE, solarSystemId: 30000142, oreLines },
    },
  } as unknown as DisplayRow;
}

function itemsFor(rows: readonly DisplayRow[]) {
  const { result } = renderHook(() =>
    useTaxAttentionItems({
      data,
      resolvedCharacterFilter: 'all',
      personalRows: rows,
      displayRows: rows,
      payeeById: new Map(),
      unlinkedPayees: [],
      openPayeeManager: vi.fn(),
      corpView: null,
      failedClaims: new Set(),
      reloadCorpBooks: vi.fn(),
      systemName: () => 'Jita',
      systemNames: new Map(),
      refresh: vi.fn(),
      openDetail: vi.fn(),
      openUnassign: vi.fn(),
      resolve: { open: vi.fn(), hidden: new Set(), hide: vi.fn() },
    })
  );
  return result.current;
}

describe('useTaxAttentionItems: ore that could not be priced', () => {
  it('raises no notice when the only unpriced ore is on a dismissed entry', () => {
    expect(itemsFor([displayRow('dismissed')]).find((i) => i.id === 'unpriced')).toBeUndefined();
  });

  it('names the hub and ore of a visible entry and links to that entry', () => {
    const item = itemsFor([displayRow('unassigned')]).find((i) => i.id === 'unpriced');
    expect(item?.title).toBe('Some ore could not be priced');
    render(<>{item?.detail}</>);
    expect(screen.getByText('Jita has no buy orders for Banidine.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `${DATE} · Jita — Banidine` })).toBeInTheDocument();
  });
});
