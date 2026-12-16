import { beforeEach, describe, expect, it } from 'vitest';
import { db, type BuildPlanRecord } from '@/db';
import { useBuildGroups } from './buildGroups';
import { useExpandedGroups } from './expandedGroups';
import { ownerIdFor, VISITOR_OWNER_ID } from '@/lib/visitorOwner';
import { adoptVisitorBuilds } from './visitorOwner';

function plan(id: string, characterId: number): BuildPlanRecord {
  return {
    id,
    characterId,
    name: 'Rifter',
    blueprintTypeID: 683,
    runs: 1,
    me: 0,
    te: 0,
    facility: 'npcStation',
    rigLevel: 'none',
    security: 'highsec',
    hubId: 'jita',
    updatedAt: 1,
  };
}

describe('visitor owner', () => {
  beforeEach(async () => {
    await db.buildPlans.clear();
    await db.settings.clear();
  });

  it('uses the visitor id only when there is no Character', () => {
    expect(ownerIdFor(null)).toBe(VISITOR_OWNER_ID);
    expect(ownerIdFor(42)).toBe(42);
  });

  it('moves visitor plans and groups to the new Character', async () => {
    await db.buildPlans.bulkPut([plan('a', VISITOR_OWNER_ID), plan('b', 7)]);
    await useBuildGroups.getState().hydrate();
    await useBuildGroups.getState().setValue({
      [VISITOR_OWNER_ID]: [{ id: 'g1', name: 'Mine', order: 0 }],
      7: [{ id: 'g0', name: 'Old', order: 0 }],
    });

    expect(await adoptVisitorBuilds(42)).toBe(true);

    expect((await db.buildPlans.get('a'))?.characterId).toBe(42);
    expect((await db.buildPlans.get('b'))?.characterId).toBe(7);
    const groups = useBuildGroups.getState().value;
    expect(groups[VISITOR_OWNER_ID]).toBeUndefined();
    expect(groups[42]?.map((g) => g.id)).toEqual(['g1']);
    expect(groups[7]?.map((g) => g.id)).toEqual(['g0']);
  });

  it('moves the groups a visitor expanded to the new Character, merged with theirs', async () => {
    await useExpandedGroups.getState().hydrate();
    await useExpandedGroups.getState().setValue({
      [VISITOR_OWNER_ID]: ['g1', 'g2'],
      42: ['g2', 'g3'],
      7: ['g9'],
    });

    expect(await adoptVisitorBuilds(42)).toBe(true);

    const expanded = useExpandedGroups.getState().value;
    expect(expanded[VISITOR_OWNER_ID]).toBeUndefined();
    expect(expanded[42]).toEqual(['g2', 'g3', 'g1']);
    expect(expanded[7]).toEqual(['g9']);
  });

  it('does nothing when the visitor made nothing', async () => {
    await useBuildGroups.getState().hydrate();
    await useExpandedGroups.getState().hydrate();
    await useExpandedGroups.getState().setValue({ 7: ['g9'] });
    expect(await adoptVisitorBuilds(42)).toBe(false);
    expect(useExpandedGroups.getState().value).toEqual({ 7: ['g9'] });
  });
});
