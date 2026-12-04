import { beforeEach, describe, expect, it, vi } from 'vitest';

const { classifyPaste, loadFittingFromText, fittingShareCode } = vi.hoisted(() => ({
  classifyPaste: vi.fn(),
  loadFittingFromText: vi.fn(),
  fittingShareCode: vi.fn(),
}));

vi.mock('@/app/pasteRouting', () => ({ classifyPaste }));
vi.mock('@/features/fittings/loadFittingFromText', () => ({ loadFittingFromText }));
vi.mock('@/features/fittings/fittingExportText', () => ({ fittingShareCode }));

import { routePublicPaste } from './routePublicPaste';

const classified = (destination: string | null) =>
  classifyPaste.mockResolvedValue({ destination, degraded: false });

describe('routePublicPaste', () => {
  beforeEach(() => vi.resetAllMocks());

  it('sends a cargo list to the public appraisal', async () => {
    classified('appraisal');
    expect(await routePublicPaste('Tritanium 5')).toEqual({
      kind: 'appraisal',
      text: 'Tritanium 5',
    });
  });

  it('sends a survey scan to the survey start', async () => {
    classified('survey');
    expect(await routePublicPaste('scan')).toEqual({ kind: 'survey', text: 'scan' });
  });

  it.each([
    ['dscan', 'dscan'],
    ['pilotList', 'local'],
  ])('sends %s to the public %s page', async (destination, kind) => {
    classified(destination);
    expect(await routePublicPaste('x')).toEqual({ kind, text: 'x' });
  });

  it('turns a fit into a share code', async () => {
    classified('fitting');
    loadFittingFromText.mockResolvedValue({ kind: 'fitting', fitting: { name: 'x' } });
    fittingShareCode.mockResolvedValue('CODE');
    expect(await routePublicPaste('[Rifter, x]')).toEqual({ kind: 'fitting', code: 'CODE' });
  });

  it('keeps a share code that is already one', async () => {
    classified('fitting');
    loadFittingFromText.mockResolvedValue({ kind: 'share', code: 'ABC' });
    expect(await routePublicPaste('x')).toEqual({ kind: 'fitting', code: 'ABC' });
  });

  it('calls a fit that will not load unreadable', async () => {
    classified('fitting');
    loadFittingFromText.mockResolvedValue({ kind: 'failed' });
    expect(await routePublicPaste('x')).toEqual({ kind: 'unreadable' });
  });

  it.each(['skillPlan', 'blueprintList'])('asks for a login on %s', async (destination) => {
    classified(destination);
    expect(await routePublicPaste('x')).toEqual({ kind: 'login' });
    expect(loadFittingFromText).not.toHaveBeenCalled();
  });

  it('will not guess a Local list when the catalogues failed to load', async () => {
    classifyPaste.mockResolvedValue({ destination: 'pilotList', degraded: true });
    expect(await routePublicPaste('Aria Voss\nBrann Kestrel')).toEqual({ kind: 'unreadable' });
  });

  it('calls an unrecognised paste unreadable', async () => {
    classified(null);
    expect(await routePublicPaste('hello')).toEqual({ kind: 'unreadable' });
    classifyPaste.mockRejectedValue(new Error('x'));
    expect(await routePublicPaste('hello')).toEqual({ kind: 'unreadable' });
  });
});
