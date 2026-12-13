import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { NO_SKILL_OVERRIDES } from '@/engine/fittings/skillOverrides';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { pilotUnder, useSkillOverrides, useStatsConditions } from './statsConditions';

vi.mock('@/sde/loadSde', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/sde/loadSde')>()),
  loadSkills: async () => [],
}));
vi.mock('@/features/skills/skillMap', () => ({
  loadSkillCatalog: async () => ({
    engineSkills: new Map(
      [
        { typeID: 1, name: 'Base', rank: 1, prereqs: [] },
        { typeID: 2, name: 'Advanced', rank: 2, prereqs: [{ typeID: 1, level: 3 }] },
      ].map((skill) => [skill.typeID, skill])
    ),
  }),
}));
vi.mock('./useTrainingSchedule', () => ({
  useTrainingSchedule: () => ({
    scheduleEntriesFor: () => [{ seconds: 3600 }, { seconds: 3600 }],
  }),
}));

const { SkillOverridesControl } = await import('./SkillOverridesControl');

const PLAN = {
  id: 'p1',
  characterId: 7,
  name: 'Loki DPS',
  entries: [{ skillTypeID: 2, targetLevel: 1 }],
  remapCount: 0,
  updatedAt: 0,
};

beforeEach(async () => {
  useActiveCharacter.setState({ activeCharacterId: 7 });
  await db.skillPlans.put(PLAN);
});

afterEach(async () => {
  useSkillOverrides.setState({ skills: NO_SKILL_OVERRIDES });
  await db.skillPlans.clear();
});

const profile = { skillLevels: new Map(), implantTypeIds: [], boosterTypeIds: [] };

describe('applying a Skill Plan to a Fitting', () => {
  it('offers the Character’s plans and applies the chosen one', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <SkillOverridesControl />
      </MemoryRouter>
    );
    await user.click(screen.getByRole('combobox', { name: 'Skills' }));
    const option = await screen.findByRole('option', { name: /Loki DPS/ });
    expect(option).toHaveTextContent('2 levels · 2h');
    await user.click(option);

    expect(useSkillOverrides.getState().skills.planId).toBe('p1');
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Skills' })).toHaveTextContent('Own + Loki DPS')
    );
  });

  it('counts the plan and its prerequisites, and follows an edit to the plan', async () => {
    useSkillOverrides.setState({ skills: { base: 'character', levels: {}, planId: 'p1' } });
    const { result } = renderHook(() => useStatsConditions());
    const levels = async () => [...(await pilotUnder(profile, result.current)).skillLevels];

    await waitFor(() => expect(result.current.planEntries).toBeDefined());
    expect(await levels()).toEqual([
      [2, 1],
      [1, 3],
    ]);

    await db.skillPlans.put({ ...PLAN, entries: [{ skillTypeID: 1, targetLevel: 5 }] });
    await waitFor(async () => expect(await levels()).toEqual([[1, 5]]));
  });

  it('drops the plan when it is deleted', async () => {
    useSkillOverrides.setState({ skills: { base: 'character', levels: {}, planId: 'p1' } });
    renderHook(() => useStatsConditions());
    await db.skillPlans.clear();
    await waitFor(() => expect(useSkillOverrides.getState().skills.planId).toBeUndefined());
  });

  it('drops the plan when the Character changes', () => {
    useSkillOverrides.setState({ skills: { base: 'character', levels: {}, planId: 'p1' } });
    useActiveCharacter.setState({ activeCharacterId: 8 });
    expect(useSkillOverrides.getState().skills.planId).toBeUndefined();
  });
});
