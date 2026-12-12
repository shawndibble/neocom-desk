import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { linkStartPop, useStartPopLinks } from './startPopLink';
import { useDismissedPopLinks } from './surveyPref';

const { linkSharedPopSurvey, loadSharedPopsCached } = vi.hoisted(() => ({
  linkSharedPopSurvey: vi.fn(),
  loadSharedPopsCached: vi.fn(),
}));
vi.mock('@/sync/sharedPops', async () => ({
  ...(await vi.importActual<object>('@/sync/sharedPops')),
  linkSharedPopSurvey,
}));
vi.mock('@/features/notifications/sharedPopsCache', () => ({ loadSharedPopsCached }));

const alreadyLinked = { code: 'functions/failed-precondition', message: 'already linked' };
const stored = () => useStartPopLinks.getState().bySurvey.s1;

beforeEach(async () => {
  linkSharedPopSurvey.mockReset().mockResolvedValue(undefined);
  loadSharedPopsCached.mockReset().mockResolvedValue([{ id: 'p1', viewerCharacterIds: [9] }]);
  await db.settings.clear();
  useDismissedPopLinks.setState({ value: [], hydrated: false });
  useStartPopLinks.setState({ bySurvey: {} });
});

describe('linkStartPop', () => {
  it('links as a Character that sees the pop, never over another scan, and stops asking', async () => {
    const done = linkStartPop('p1', 's1', 7);
    expect(stored()?.status).toBe('linking');
    await done;

    expect(linkSharedPopSurvey).toHaveBeenCalledWith('p1', 's1', {
      onlyIfUnlinked: true,
      characterId: 9,
    });
    expect(stored()?.status).toBe('linked');
    expect(useDismissedPopLinks.getState().value).toEqual(['s1']);
  });

  it('records that the pop already has a scan', async () => {
    linkSharedPopSurvey.mockRejectedValue(alreadyLinked);
    await linkStartPop('p1', 's1', 7);

    expect(stored()?.status).toBe('taken');
    expect(useDismissedPopLinks.getState().value).toEqual([]);
  });

  it('replaces the scan when asked to, and keeps asking if that fails', async () => {
    linkSharedPopSurvey.mockRejectedValue(new Error('offline'));
    await linkStartPop('p1', 's1', 7, { replace: true });

    expect(linkSharedPopSurvey).toHaveBeenCalledWith('p1', 's1', {
      onlyIfUnlinked: false,
      characterId: 9,
    });
    expect(stored()?.status).toBe('replaceFailed');
  });

  it('leaves the usual prompt to ask when the first link fails', async () => {
    linkSharedPopSurvey.mockRejectedValue(new Error('offline'));
    await linkStartPop('p1', 's1', 7);

    expect(stored()?.status).toBe('fallback');
  });
});
