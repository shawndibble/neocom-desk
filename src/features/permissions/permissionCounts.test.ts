import { describe, expect, it } from 'vitest';
import { SCOPE_GROUPS, WRITE_GROUPS } from '@/esi/registry';
import { CORE_GRANT, SCOPES, scopesForGroup } from '@/esi/scopes';
import { countGrantedPermissions, orderForPicker, pickerTone } from './permissionCounts';

describe('countGrantedPermissions', () => {
  it('counts out of every Permission the app asks for', () => {
    expect(countGrantedPermissions([])).toEqual({ granted: 0, total: SCOPE_GROUPS.length });
  });

  it('counts Corporation, Military Campaigns and the Write to EVE Permissions', () => {
    const named = ['corp', 'militaryCampaigns', ...WRITE_GROUPS] as const;
    const held = SCOPE_GROUPS.filter((g) => !named.includes(g as (typeof named)[number]));
    const base = held.flatMap((group) => [...scopesForGroup(group)]);
    for (const group of named) {
      const without = countGrantedPermissions(base).granted;
      const withGroup = countGrantedPermissions([...base, ...scopesForGroup(group)]).granted;
      expect(withGroup).toBe(without + 1);
    }
  });

  it('does not count a Permission with one of its scopes missing', () => {
    const group = SCOPE_GROUPS.find((g) => scopesForGroup(g).length > 1);
    if (group === undefined) return;
    const partial = scopesForGroup(group).slice(1);
    expect(countGrantedPermissions(partial).granted).toBe(
      SCOPE_GROUPS.filter((g) => scopesForGroup(g).every((s) => partial.includes(s))).length
    );
  });

  it('counts every Permission for a grant of every scope', () => {
    const all = SCOPE_GROUPS.flatMap((group) => [...scopesForGroup(group)]);
    expect(countGrantedPermissions(all)).toEqual({
      granted: SCOPE_GROUPS.length,
      total: SCOPE_GROUPS.length,
    });
  });

  it('ignores Core Grant scopes, which belong to no Permission', () => {
    expect(countGrantedPermissions([...CORE_GRANT]).granted).toBe(0);
  });

  it('counts the Base Grant short only by the opt-in Write to EVE Permissions', () => {
    expect(countGrantedPermissions([...SCOPES])).toEqual({
      granted: SCOPE_GROUPS.length - WRITE_GROUPS.length,
      total: SCOPE_GROUPS.length,
    });
  });
});

describe('pickerTone', () => {
  it.each([
    [14, 14, 'success'],
    [9, 14, 'warning'],
    [3, 14, 'danger'],
  ])('%i of %i is %s', (granted, total, tone) => {
    expect(pickerTone({ granted, total })).toBe(tone);
  });
});

describe('orderForPicker', () => {
  const row = (characterId: number, name: string, granted: number) => ({
    characterId,
    name,
    granted,
    total: 14,
  });

  it('lists Characters that need Permissions first, fewest granted first, then the complete ones by name', () => {
    const { needs, complete } = orderForPicker([
      row(1, 'Zed', 14),
      row(2, 'Mid', 9),
      row(3, 'Low', 3),
      row(4, 'Abe', 14),
    ]);
    expect(needs.map((r) => r.name)).toEqual(['Low', 'Mid']);
    expect(complete.map((r) => r.name)).toEqual(['Abe', 'Zed']);
  });

  it('breaks a tie on granted count by name', () => {
    const { needs } = orderForPicker([row(1, 'Bea', 5), row(2, 'Ann', 5)]);
    expect(needs.map((r) => r.name)).toEqual(['Ann', 'Bea']);
  });
});
