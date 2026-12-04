import { describe, it, expect, vi, beforeEach } from 'vitest';
import { loadCharacterSkills, loadUniverseType } from '@/features/skills/data';
import { loadShipTree, loadSkills, loadTypes } from '@/sde/loadSde';
import { skillQueueDomain } from './skillQueue';

vi.mock('@/features/skills/data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/skills/data')>();
  return { ...actual, loadUniverseType: vi.fn(), loadCharacterSkills: vi.fn() };
});
vi.mock('@/sde/loadSde', () => ({
  loadSkills: vi.fn(),
  loadTypes: vi.fn(),
  loadShipTree: vi.fn(),
}));

const fire = {
  eventId: 'skillLevelComplete',
  characterId: 7,
  skillId: 3405,
  level: 4,
} as Parameters<typeof skillQueueDomain.render>[0];

describe('skillQueueDomain.render skill name', () => {
  beforeEach(() => {
    vi.mocked(loadUniverseType).mockReset();
    vi.mocked(loadSkills).mockReset();
    vi.mocked(loadTypes).mockReset();
    vi.mocked(loadTypes).mockResolvedValue({});
    vi.mocked(loadShipTree).mockResolvedValue({ ships: [] } as never);
    vi.mocked(loadCharacterSkills).mockResolvedValue({ data: { skills: [] } } as never);
  });

  it('names the skill from the SDE without touching ESI', async () => {
    vi.mocked(loadSkills).mockResolvedValue([{ typeID: 3405, name: 'Drones' }] as never);
    expect((await skillQueueDomain.render(fire, 'Kestrel')).body).toBe(
      'Kestrel finished training Drones IV.'
    );
    expect(loadUniverseType).not.toHaveBeenCalled();
  });

  it('names the skill from the baked types when the skill table lacks it', async () => {
    vi.mocked(loadSkills).mockResolvedValue([]);
    vi.mocked(loadTypes).mockResolvedValue({ '3405': { name: 'Drones' } } as never);
    expect((await skillQueueDomain.render(fire, 'Kestrel')).body).toContain('Drones IV');
    expect(loadUniverseType).not.toHaveBeenCalled();
  });

  it('falls back to the SDE API for a skill the bake lacks, or when the bake will not load', async () => {
    vi.mocked(loadUniverseType).mockResolvedValue({ data: { name: 'New Skill' } } as never);
    vi.mocked(loadSkills).mockResolvedValue([]);
    expect((await skillQueueDomain.render(fire, 'Kestrel')).body).toContain('New Skill');
    vi.mocked(loadSkills).mockRejectedValue(new Error('offline'));
    vi.mocked(loadTypes).mockRejectedValue(new Error('offline'));
    expect((await skillQueueDomain.render(fire, 'Kestrel')).body).toContain('New Skill');
  });

  it('appends the hulls the finished level unlocks', async () => {
    vi.mocked(loadSkills).mockResolvedValue([{ typeID: 3405, name: 'Drones' }] as never);
    vi.mocked(loadShipTree).mockResolvedValue({
      ships: [{ name: 'Ibis', required: [{ skillTypeID: 3405, level: 4 }] }],
    } as never);
    expect((await skillQueueDomain.render(fire, 'Kestrel')).body).toBe(
      'Kestrel finished training Drones IV. Now flyable: Ibis.'
    );
  });
});
