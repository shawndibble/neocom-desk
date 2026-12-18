import { describe, expect, it, vi } from 'vitest';
import { createPilotsProvider } from './pilotsProvider';

const MERO = { characterId: 42, name: 'Mero Otichoda' };

function setup(search = vi.fn().mockResolvedValue([MERO]), debounceMs = 0) {
  const open = vi.fn();
  const provider = createPilotsProvider({ search, open, hint: 'Pilot Lookup', debounceMs });
  return { provider, search, open };
}

describe('pilots provider', () => {
  it('lists the pilots a name or part of a name finds, and opens the one picked', async () => {
    const found = [MERO, { characterId: 43, name: 'Mero Otichoda II' }];
    const { provider, search, open } = setup(vi.fn().mockResolvedValue(found));
    const results = await provider.search('mero oti', new AbortController().signal);
    expect(search).toHaveBeenCalledWith('mero oti', expect.any(AbortSignal));
    expect(results.map((result) => result.label)).toEqual(['Mero Otichoda', 'Mero Otichoda II']);
    results[1].run();
    expect(open).toHaveBeenCalledWith(43);
  });

  it('answers a query that is not shaped like a name at once, without a pending lookup or a request', () => {
    const { provider, search } = setup();
    expect(provider.search('a;b?', new AbortController().signal)).toEqual([]);
    expect(search).not.toHaveBeenCalled();
  });

  it('waits for three characters before the palette runs it', () => {
    expect(setup().provider.minQueryLength).toBe(3);
  });

  it('shows at most six pilots', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ characterId: i + 1, name: `Mero ${i}` }));
    const { provider } = setup(vi.fn().mockResolvedValue(many));
    expect(await provider.search('mero', new AbortController().signal)).toHaveLength(6);
  });

  it('returns nothing when no pilot matches', async () => {
    const { provider } = setup(vi.fn().mockResolvedValue([]));
    expect(await provider.search('Nobody Here', new AbortController().signal)).toEqual([]);
  });

  it.each(['two\nlines', 'x'.repeat(38), 'bad!name', '<script>'])(
    'does not look up %j, which cannot be a pilot name',
    async (query) => {
      const { provider, search } = setup();
      expect(await provider.search(query, new AbortController().signal)).toEqual([]);
      expect(search).not.toHaveBeenCalled();
    }
  );

  it('makes no request when the query is replaced before the pause ends', async () => {
    const { provider, search } = setup(undefined, 50);
    const controller = new AbortController();
    const pending = provider.search('Mero Otichoda', controller.signal);
    controller.abort();
    expect(await pending).toEqual([]);
    expect(search).not.toHaveBeenCalled();
  });

  it('lets a failed lookup reject, so the palette shows its group error rather than no results', async () => {
    const { provider } = setup(vi.fn().mockRejectedValue(new Error('offline')));
    await expect(provider.search('Mero Otichoda', new AbortController().signal)).rejects.toThrow(
      'offline'
    );
  });
});
