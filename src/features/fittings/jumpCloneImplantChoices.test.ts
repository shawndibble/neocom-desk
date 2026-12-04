import { describe, expect, it, vi } from 'vitest';
import { loadCharacterClones } from '@/features/character/clones';
import { loadJumpCloneChoices } from './jumpCloneImplantChoices';

vi.mock('@/features/character/clones', () => ({ loadCharacterClones: vi.fn() }));
vi.mock('@/features/character/cloneNicknames', () => ({
  readCloneNicknames: vi.fn(async () => ({ 8: 'Mining' })),
  cloneOwnName: (clone: { jump_clone_id: number; name?: string }, nicks: Record<number, string>) =>
    nicks[clone.jump_clone_id] ?? clone.name,
}));

describe('loadJumpCloneChoices', () => {
  it('lists implanted clones by nickname or place, and omits empty ones', async () => {
    vi.mocked(loadCharacterClones).mockResolvedValue({
      cached: {
        data: {
          jump_clones: [
            {
              jump_clone_id: 7,
              location_id: 1,
              location_type: 'station',
              implants: [5],
              name: 'Jita',
            },
            { jump_clone_id: 8, location_id: 2, location_type: 'station', implants: [6, 9] },
            { jump_clone_id: 9, location_id: 3, location_type: 'station', implants: [] },
            { jump_clone_id: 10, location_id: 4, location_type: 'station', implants: [3] },
          ],
        },
      },
    } as never);
    expect(await loadJumpCloneChoices(1)).toEqual([
      { id: 7, label: 'Jita', implants: [5] },
      { id: 8, label: 'Mining', implants: [6, 9] },
      { id: 10, label: '#4', implants: [3] },
    ]);
  });
});
