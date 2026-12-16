import { db } from '@/db';
import { VISITOR_OWNER_ID } from '@/lib/visitorOwner';
import { buildGroupsFor, useBuildGroups, withBuildGroups } from './buildGroups';

export async function adoptVisitorBuilds(characterId: number): Promise<boolean> {
  const moved = await db.buildPlans
    .where('characterId')
    .equals(VISITOR_OWNER_ID)
    .modify({ characterId });
  await useBuildGroups.getState().hydrate();
  const value = useBuildGroups.getState().value;
  const visitorGroups = buildGroupsFor(value, VISITOR_OWNER_ID);
  if (visitorGroups.length > 0) {
    const without = withBuildGroups(value, VISITOR_OWNER_ID, []);
    await useBuildGroups
      .getState()
      .setValue(
        withBuildGroups(without, characterId, [
          ...buildGroupsFor(without, characterId),
          ...visitorGroups,
        ])
      );
  }
  return moved > 0 || visitorGroups.length > 0;
}
