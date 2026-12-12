import { describe, expect, it, vi } from 'vitest';
import { HOLOGRAM_SKINS_URL } from './skinsUrl';

const createHologram = vi.fn((urls: unknown) => ({ urls }));
vi.mock('@neocomdesk/eve-ship-hologram', () => ({ createHologram }));

describe('loadHologram', () => {
  it('makes one hologram of our hosted build, and the backdrop the app serves', async () => {
    const { loadHologram } = await import('./hologramRuntime');
    const [a, b] = await Promise.all([loadHologram(), loadHologram()]);
    expect(a).toBe(b);
    expect(createHologram).toHaveBeenCalledTimes(1);
    expect(createHologram).toHaveBeenCalledWith({
      baseUrl: HOLOGRAM_SKINS_URL,
      backdropUrl: '/hologram/',
    });
  });
});
