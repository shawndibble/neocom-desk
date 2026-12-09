import { describe, expect, it } from 'vitest';
import { payeeOptionsWith } from './payeeOptions';

const bureau = { id: 'bureau', name: 'Bureau of Unified Harvesting' };
const other = { id: 'other', name: 'Other' };
const archived = { id: 'archived', name: 'Archived' };

describe('payeeOptionsWith', () => {
  it('lists a held Payee that is already pickable once', () => {
    expect(payeeOptionsWith([bureau, other], [bureau, bureau]).map((p) => p.id)).toEqual([
      'bureau',
      'other',
    ]);
  });

  it('adds a held Payee that is not pickable, once', () => {
    expect(payeeOptionsWith([other], [archived, archived]).map((p) => p.id)).toEqual([
      'other',
      'archived',
    ]);
  });
});
