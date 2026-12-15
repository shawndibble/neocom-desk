import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { NO_SKILL_OVERRIDES } from '@/engine/fittings/skillOverrides';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useSkillOverrides } from './statsConditions';

vi.mock('./useTrainingSchedule', () => ({
  useTrainingSchedule: () => ({
    catalog: {},
    scheduleEntriesFor: () => [{ seconds: 3600 }],
  }),
  usePlannedLevels: () => new Map([[1, 3]]),
}));

const { AppliedPlanLine } = await import('./AppliedPlanLine');

afterEach(async () => {
  useSkillOverrides.setState({ skills: NO_SKILL_OVERRIDES });
  await db.skillPlans.clear();
});

describe('AppliedPlanLine', () => {
  it('says what the plan adds and how many missing skills it covers', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    await db.skillPlans.put({
      id: 'p1',
      characterId: 7,
      name: 'Loki DPS',
      entries: [{ skillTypeID: 1, targetLevel: 3 }],
      remapCount: 0,
      updatedAt: 0,
    });
    useSkillOverrides.setState({ skills: { base: 'character', levels: {}, planId: 'p1' } });
    render(
      <MemoryRouter>
        <AppliedPlanLine
          missing={[
            { skillTypeID: 1, targetLevel: 3 },
            { skillTypeID: 2, targetLevel: 1 },
          ]}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText(/1 level added, 1h 0m of training\./)).toHaveTextContent(
      'Covers 1 of 2 missing skills.'
    );
    expect(screen.getByRole('link', { name: 'Open plan' })).toHaveAttribute(
      'href',
      '/skills/plans/p1'
    );
  });
});
