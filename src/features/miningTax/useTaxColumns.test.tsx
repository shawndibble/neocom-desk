import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import '@/i18n';
import type { MiningTaxAssignmentRecord } from '@/db';
import type { DisplayRow } from './groupRows';
import { TAX_COLUMN_IDS } from './taxColumns';
import { useTaxColumns } from './useTaxColumns';

function taxOwedTone(status: DisplayRow['status']) {
  const { result } = renderHook(() =>
    useTaxColumns({
      isPhone: false,
      showOreColumn: false,
      showValueColumn: true,
      showCharacterColumn: false,
      showSelectColumn: false,
      visibleColumns: TAX_COLUMN_IDS,
      typeNames: new Map(),
      systemSecurity: new Map(),
      selection: new Set(),
      expandedCombined: new Set(),
      toggleRowSelected: () => undefined,
      toggleCombinedExpanded: () => undefined,
      estimatedValueOf: () => 0,
      systemName: () => 'Efa',
      payeeDisplayName: () => 'Corp Wallet',
      corpStateLabel: () => '',
      statusWidthClass: 'sm:w-32',
    })
  );
  const column = result.current.allColumns.find((c) => c.id === 'taxOwed');
  const row = {
    key: status,
    status,
    assignment: { taxOwed: 1_000 } as MiningTaxAssignmentRecord,
  } as DisplayRow;
  const tone = column?.cellClassName;
  return typeof tone === 'function' ? tone(row) : tone;
}

describe('useTaxColumns Tax owed tone', () => {
  it('reds only what is still owed', () => {
    expect(taxOwedTone('outstanding')).toBe('text-isk-neg');
  });

  it.each(['paid', 'dismissed', 'tracked'] as const)(
    'leaves a %s figure in the row text colour',
    (status) => {
      expect(taxOwedTone(status) ?? '').not.toMatch(/text-/);
    }
  );
});
