import { beforeEach, describe, expect, it, vi } from 'vitest';

const { loadFittingFromText, fittingShareCode } = vi.hoisted(() => ({
  loadFittingFromText: vi.fn(),
  fittingShareCode: vi.fn(),
}));

vi.mock('@/features/fittings/loadFittingFromText', () => ({ loadFittingFromText }));
vi.mock('@/features/fittings/fittingExportText', () => ({ fittingShareCode }));

import { fittingShareCodeFromText } from './fittingShareCodeFromText';

describe('fittingShareCodeFromText', () => {
  beforeEach(() => vi.resetAllMocks());

  it('encodes a fit read from EFT, DNA or a killmail link as a Fitting Share Code', async () => {
    const fitting = { name: 'Rifter' };
    loadFittingFromText.mockResolvedValue({ kind: 'fitting', fitting });
    fittingShareCode.mockResolvedValue('2.CODE');
    expect(await fittingShareCodeFromText('587:484;1::')).toBe('2.CODE');
    expect(loadFittingFromText).toHaveBeenCalledWith('587:484;1::');
    expect(fittingShareCode).toHaveBeenCalledWith(fitting);
  });

  it('keeps a Fitting Share Code it is given', async () => {
    loadFittingFromText.mockResolvedValue({ kind: 'share', code: '2.ABC' });
    expect(await fittingShareCodeFromText('https://neocomdesk.com/ships/fittings?f=2.ABC')).toBe(
      '2.ABC'
    );
    expect(fittingShareCode).not.toHaveBeenCalled();
  });

  it('gives null for text that is not a fit', async () => {
    loadFittingFromText.mockResolvedValue({ kind: 'failed', error: 'unrecognised' });
    expect(await fittingShareCodeFromText('hello')).toBeNull();
  });

  it('gives null for a fit too large to encode', async () => {
    loadFittingFromText.mockResolvedValue({ kind: 'fitting', fitting: { name: 'x' } });
    fittingShareCode.mockResolvedValue(null);
    expect(await fittingShareCodeFromText('[Rifter, x]')).toBeNull();
  });
});
