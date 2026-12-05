import { describe, expect, it } from 'vitest';
import type { DisplayRow } from '@/features/miningTax/groupRows';
import {
  canonicalizePayeeFilter,
  filterRowsByPayee,
  payeeFilterParam,
  resolvePayeeFilter,
  togglePayeeFilter,
  UNKNOWN_PAYEE_FILTER,
} from './payeeFilter';

const rowFor = (payeeId: string | undefined) =>
  ({ key: String(payeeId), assignment: payeeId === undefined ? null : { payeeId } }) as DisplayRow;

describe('payeeFilterParam', () => {
  const codec = payeeFilterParam();
  it('reads absent as all, none as none, and a list as a set', () => {
    expect(codec.parse(null)).toBe('all');
    expect(codec.parse('none')).toBe('none');
    expect(codec.parse('b,a')).toEqual(new Set(['a', 'b']));
  });
  it('writes a sorted list, and nothing for all', () => {
    expect(codec.serialize('all')).toBeNull();
    expect(codec.serialize('none')).toBe('none');
    expect(codec.serialize(new Set(['b', 'a']))).toBe('a,b');
  });
});

describe('resolvePayeeFilter', () => {
  it('drops unknown ids and reads a fully known or fully unknown set as all', () => {
    expect(resolvePayeeFilter(new Set(['a', 'x']), ['a', 'b'])).toEqual(new Set(['a']));
    expect(resolvePayeeFilter(new Set(['a', 'b']), ['a', 'b'])).toBe('all');
    expect(resolvePayeeFilter(new Set(['x']), ['a', 'b'])).toBe('all');
  });
  it('keeps none only while there are Payees to leave it with', () => {
    expect(resolvePayeeFilter('none', ['a'])).toBe('none');
    expect(resolvePayeeFilter('none', [])).toBe('all');
  });
});

describe('filterRowsByPayee', () => {
  const rows = [rowFor('a'), rowFor('b'), rowFor(undefined)];
  it('passes everything for all and nothing for none', () => {
    expect(filterRowsByPayee(rows, 'all')).toBe(rows);
    expect(filterRowsByPayee(rows, 'none')).toEqual([]);
  });
  it('drops rows with no Payee once a specific one is selected', () => {
    expect(filterRowsByPayee(rows, new Set(['a']))).toEqual([rows[0]]);
  });
  it('reads a row of an aliased Payee as the Payee it is merged into', () => {
    const aliased = [rowFor('stored'), rowFor('corp-book:1'), rowFor('b')];
    const aliases = new Map([['corp-book:1', 'stored']]);
    expect(filterRowsByPayee(aliased, new Set(['stored']), aliases)).toEqual([
      aliased[0],
      aliased[1],
    ]);
    expect(filterRowsByPayee(aliased, new Set(['b']), aliases)).toEqual([aliased[2]]);
  });
});

describe('canonicalizePayeeFilter', () => {
  const aliases = new Map([['corp-book:1', 'stored']]);
  it('moves a merged Payee id onto the entry it is listed under, so an old link keeps its pick', () => {
    expect(canonicalizePayeeFilter(new Set(['corp-book:1', 'b']), aliases)).toEqual(
      new Set(['stored', 'b'])
    );
    expect(canonicalizePayeeFilter(new Set(['corp-book:1']), aliases)).toEqual(new Set(['stored']));
  });
  it('leaves all and none alone', () => {
    expect(canonicalizePayeeFilter('all', aliases)).toBe('all');
    expect(canonicalizePayeeFilter('none', aliases)).toBe('none');
  });
});

describe('togglePayeeFilter', () => {
  it('unticks one from all, and lands on none after the last', () => {
    expect(togglePayeeFilter('all', ['a', 'b'], 'a')).toEqual(new Set(['b']));
    expect(togglePayeeFilter(new Set(['a']), ['a', 'b'], 'a')).toBe('none');
  });
  it('ticking every Payee reads as all', () => {
    expect(togglePayeeFilter(new Set(['a']), ['a', 'b'], 'b')).toBe('all');
    expect(togglePayeeFilter('none', ['a'], 'a')).toBe('all');
  });
});

describe('the Unknown Payee option', () => {
  const isOrphaned = (dr: DisplayRow) => dr.key === 'dead';

  it('keeps the rows whose Payee no longer exists', () => {
    const rows = [rowFor('a'), rowFor('dead'), rowFor(undefined)];
    expect(
      filterRowsByPayee(rows, new Set([UNKNOWN_PAYEE_FILTER]), new Map(), isOrphaned).map(
        (r) => r.key
      )
    ).toEqual(['dead']);
    expect(
      filterRowsByPayee(rows, new Set(['a', UNKNOWN_PAYEE_FILTER]), new Map(), isOrphaned).map(
        (r) => r.key
      )
    ).toEqual(['a', 'dead']);
  });

  it('survives resolving while it is one of the options', () => {
    expect(
      resolvePayeeFilter(new Set([UNKNOWN_PAYEE_FILTER]), ['a', 'b', UNKNOWN_PAYEE_FILTER])
    ).toEqual(new Set([UNKNOWN_PAYEE_FILTER]));
  });
});
