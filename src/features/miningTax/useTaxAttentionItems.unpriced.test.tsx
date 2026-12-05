import { describe, expect, it, vi } from 'vitest';
import { render, renderHook, screen } from '@testing-library/react';
import '@/i18n';
import type { MiningTaxAssignmentRecord, PayeeRecord } from '@/db';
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
    sellFallbackByHubAndDate: new Map(),
  },
} as unknown as TaxSnapshot;

const oreLines = [{ typeId: BANIDINE, quantity: 100 }];

function displayRow(
  status: DisplayRow['status'],
  assignment: DisplayRow['assignment'] = null
): DisplayRow {
  return {
    key: 'r1',
    status,
    assignment,
    row: {
      characterId: 1,
      characterName: 'Kestrel Vane',
      unassignedOreLines: oreLines,
      entry: { characterId: 1, date: DATE, solarSystemId: 30000142, oreLines },
    },
  } as unknown as DisplayRow;
}

function itemsFor(
  rows: readonly DisplayRow[],
  {
    snapshot = data,
    payeeById = new Map(),
  }: { snapshot?: TaxSnapshot; payeeById?: ReadonlyMap<string, PayeeRecord> } = {}
) {
  const { result } = renderHook(() =>
    useTaxAttentionItems({
      data: snapshot,
      resolvedCharacterFilter: 'all',
      personalRows: rows,
      displayRows: rows,
      payeeById,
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

  it('prices a payee with no hub at Jita, the hub its prices were read from', () => {
    const assignment = { payeeId: 'p1', oreLines } as unknown as MiningTaxAssignmentRecord;
    const payee = { id: 'p1', name: 'Ashfall Prospecting' } as PayeeRecord;
    const item = itemsFor([displayRow('outstanding', assignment)], {
      payeeById: new Map([['p1', payee]]),
    }).find((i) => i.id === 'unpriced');
    render(<>{item?.detail}</>);
    expect(screen.getByText('Jita has no buy orders for Banidine.')).toBeInTheDocument();
  });

  it('says prices are unavailable when the hub of a visible entry could not be reached', () => {
    const snapshot = {
      ...data,
      datedPrices: { ...data.datedPrices, unreachableHubs: new Set(['jita']) },
    } as TaxSnapshot;
    const item = itemsFor([displayRow('unassigned')], { snapshot }).find(
      (i) => i.id === 'unpriced'
    );
    expect(item?.title).toBe('Prices unavailable right now');
    render(<>{item?.detail}</>);
    expect(screen.getByText('No price could be loaded at Jita for Banidine.')).toBeInTheDocument();
  });
});
