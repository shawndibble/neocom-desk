import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { DisplayRow } from '@/features/miningTax/groupRows';
import type { TaxDialogActions } from '@/features/miningTax/useTaxDialogs';
import { useTaxRowInteractions } from './useTaxRowInteractions';

describe('useTaxRowInteractions', () => {
  it.each(['paid', 'dismissed', 'tracked', 'outstanding'] as const)(
    'gives a %s row the same text colour as every other row',
    (status) => {
      const { result } = renderHook(() => useTaxRowInteractions(() => '', {} as TaxDialogActions));
      const row = { key: status, status } as DisplayRow;
      expect(result.current.rowProps.rowClassName(row)).not.toMatch(/text-/);
    }
  );
});
