import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { STATUS_LABEL_KEY, type MiningTaxRowStatus } from '@/engine/miningTax/rowStatus';
import type { DisplayRow } from '@/features/miningTax/groupRows';
import type { TaxDialogActions } from '@/features/miningTax/useTaxDialogs';
import { useTaxRowInteractions } from './useTaxRowInteractions';

describe('useTaxRowInteractions', () => {
  it('styles a row the same whatever its status', () => {
    const { result } = renderHook(() => useTaxRowInteractions(() => '', {} as TaxDialogActions));
    const statuses = Object.keys(STATUS_LABEL_KEY) as MiningTaxRowStatus[];
    const classes = statuses.map((status) =>
      result.current.rowProps.rowClassName({ key: status, status } as DisplayRow)
    );
    expect(classes).toEqual(statuses.map(() => ''));
  });
});
